import { codeAreas, FIELDS, printedFields } from './template'
import { describe, expect, it, vi } from 'vitest'
import { zipSync } from 'fflate'
import type { VerifyResult } from '../../../services/verify'
import { affineFrom3, bestShift, blur, compareImages, shift, type Gray, type ImageCompare } from './image'
import { intake, IntakeError, LIMITS, sniff } from './intake'
import { compareText, idFromText, normalizeThai } from './text'
import { decide } from './verdict'

const PDF = new TextEncoder().encode('%PDF-1.7 x')
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])

describe('intake', () => {
  it('sniffs magic bytes, not names', () => {
    expect(sniff(PDF)).toBe('pdf')
    expect(sniff(PNG)).toBe('png')
    expect(sniff(JPEG)).toBe('jpeg')
    expect(sniff(new TextEncoder().encode('hello'))).toBeNull()
  })

  it('unpacks a ZIP, skipping folders, macOS metadata, nested ZIPs and other files', () => {
    const inner = zipSync({ 'x.pdf': PDF })
    const zip = zipSync({ 'a.pdf': PDF, 'scans/b.jpg': JPEG, '__MACOSX/._a.pdf': PDF, 'inner.zip': inner, 'readme.txt': new TextEncoder().encode('hi') })
    const r = intake([{ name: 'certs.zip', bytes: zip }])
    expect(r.items.map((i) => [i.name, i.kind])).toEqual([['certs.zip/a.pdf', 'pdf'], ['certs.zip/scans/b.jpg', 'jpeg']])
    expect(r.skipped).toEqual([{ name: 'certs.zip/inner.zip', reason: 'nested_zip' }, { name: 'certs.zip/readme.txt', reason: 'unsupported' }])
  })

  it('caps the number of files per check', () => {
    const files = Array.from({ length: LIMITS.zipEntries + 2 }, (_, i) => ({ name: `${i}.pdf`, bytes: PDF }))
    const r = intake(files)
    expect(r.items).toHaveLength(LIMITS.zipEntries)
    expect(r.skipped.map((s) => s.reason)).toEqual(['too_many', 'too_many'])
  })

  it('refuses a ZIP bomb and a broken ZIP', () => {
    const big = new Uint8Array(LIMITS.fileBytes - 1) // compresses to almost nothing
    const bomb = zipSync(Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`${i}.pdf`, big])))
    expect(() => intake([{ name: 'bomb.zip', bytes: bomb }])).toThrow(IntakeError)
    const broken = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])
    expect(() => intake([{ name: 'x.zip', bytes: broken }])).toThrowError('verify_zip_invalid')
  })
})

describe('text', () => {
  it('normalises Thai mark order and spacing', () => {
    expect(normalizeThai('ท่ี')).toBe(normalizeThai('ที่')) // "ที่" with marks swapped
    expect(normalizeThai(' เกียรติ  บัตร\n')).toBe('เกียรติบัตร')
  })

  it('finds the printed certificate id', () => {
    expect(idFromText('รหัสเกียรติบัตร 3F0C2B1A-1111-4222-8333-444455556666')).toBe('3f0c2b1a-1111-4222-8333-444455556666')
    expect(idFromText('ไม่มีรหัส')).toBeNull()
  })

  it('equal only when the whole text matches; lists the original lines the copy lacks', () => {
    const original = 'มหาวิทยาลัยตัวอย่าง\nธนกร ใจดี\nค่ายเขียนโปรแกรม'
    expect(compareText(original, 'มหาวิทยาลัยตัวอย่าง ธนกร ใจดี ค่ายเขียนโปรแกรม')).toEqual({ equal: true, missing: [] })
    expect(compareText(original, 'มหาวิทยาลัยตัวอย่าง\nสมชาย ปลอม\nค่ายเขียนโปรแกรม')).toEqual({ equal: false, missing: ['ธนกร ใจดี'] })
    expect(compareText(original, `${original}\nเพิ่มเติม`).equal).toBe(false)
    expect(compareText(original, '').equal).toBe(false)
  })
})

// A synthetic "certificate": lines of small dark blocks on white paper, about as big as the strokes of the template.
const LINES: [number, number, number, number][] = [[40, 40, 240, 20], [60, 100, 200, 20], [40, 160, 160, 15]]
const inked = (cx: number, cy: number) => (cx * 7 + cy * 13 + cx * cy * 5) % 11 < 5
function page(lines = LINES, w = 320, h = 240): Gray {
  const px = new Float32Array(w * h).fill(255)
  for (const [x0, y0, bw, bh] of lines)
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (inked(Math.floor(x / 4), Math.floor(y / 5))) px[(y0 + y) * w + x0 + x] = 20
  return { w, h, px }
}
const draw = (g: Gray, x0: number, y0: number, bw: number, bh: number, v = 0): Gray => {
  const px = Float32Array.from(g.px)
  for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) px[y * g.w + x] = v
  return { ...g, px }
}
const NAME = { name: 'ผู้รับ', box: { x0: 54 / 320, y0: 94 / 240, x1: 266 / 320, y1: 126 / 240 } }

describe('image', () => {
  it('identical pages match everywhere', () => {
    const r = compareImages(page(), page(), [NAME])
    expect(r.score).toBe(1)
    expect(r.tiles.some((t) => t.differs)).toBe(false)
    expect(r.regions[0]!.ok).toBe(true)
  })

  it('a signature on blank paper is shown as a difference but does not lower the score', () => {
    const signed = draw(page(), 200, 190, 80, 6)
    const r = compareImages(page(), signed, [NAME])
    expect(r.score).toBe(1)
    expect(r.tiles.some((t) => t.differs && !t.content)).toBe(true)
  })

  it('a different name fails its field', () => {
    const forged = draw(draw(page(), 60, 100, 200, 20, 255), 60, 104, 120, 12, 0)
    const r = compareImages(page(), forged, [NAME])
    expect(r.regions[0]!.ok).toBe(false)
    expect(r.score).toBeLessThan(1)
  })

  it('a one-letter change inside a field fails it, though the page score barely moves', () => {
    const tweaked = draw(page(), 140, 100, 8, 10, 255) // two blocks of the name rubbed out
    const r = compareImages(page(), tweaked, [NAME])
    expect(r.regions[0]!.ok).toBe(false)
  })

  it('a field shifted by a pixel or two as a whole still passes', () => {
    const r = compareImages(page(), shift(page(), { x: 2, y: -1 }), [NAME])
    expect(r.regions[0]!.ok).toBe(true)
  })

  it('a softer copy (shrunk, out of focus) passes; the same softness with a stroke missing does not', () => {
    expect(compareImages(page(), blur(page(), 1), [NAME]).regions[0]!.ok).toBe(true)
    expect(compareImages(page(), blur(draw(page(), 140, 100, 8, 10, 255), 1), [NAME]).regions[0]!.ok).toBe(false)
  })

  it('a field that is blank in the original fails once something is printed there, even at its edge', () => {
    const blank = page([LINES[0]!])
    expect(compareImages(blank, blank, [NAME]).regions[0]!.ok).toBe(true)
    expect(compareImages(blank, page([LINES[0]!, [258, 96, 8, 10]]), [NAME]).regions[0]!.ok).toBe(false)
  })

  it('bestShift undoes a small offset', () => {
    const moved = shift(page(), { x: -3, y: 2 })
    expect(bestShift(page(), moved)).toEqual({ x: 3, y: -2 })
  })

  it('affineFrom3 maps the three points exactly (rotation + scale + move)', () => {
    const src: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [{ x: 10, y: 10 }, { x: 50, y: 12 }, { x: 8, y: 52 }]
    const dst: typeof src = [{ x: 100, y: 200 }, { x: 180, y: 200 }, { x: 100, y: 280 }]
    const [a, b, c, d, e, f] = affineFrom3(src, dst)
    for (const [i, p] of src.entries()) {
      expect(a * p.x + c * p.y + e).toBeCloseTo(dst[i]!.x, 6)
      expect(b * p.x + d * p.y + f).toBeCloseTo(dst[i]!.y, 6)
    }
    expect(() => affineFrom3([src[0], src[0], src[0]], dst)).toThrow()
  })
})

describe('decide', () => {
  const found: VerifyResult = { status: 'verified', chain: { issued_at: '', revoked: false, doc_hash: 'ab' }, certificate: null }
  const none: VerifyResult = { status: 'unverified', chain: null, certificate: null }
  const img = (score: number, fieldsOk = true): ImageCompare => ({ score, tiles: [], regions: [{ name: 'ผู้รับ', diff: fieldsOk ? 0.2 : 2, ok: fieldsOk }] })

  it('only a hash on chain is the original — whatever the pixels say', () => {
    expect(decide({ byHash: found, byId: null, image: null, text: null })).toBe('original')
    expect(decide({ byHash: { ...found, status: 'revoked' }, byId: null, image: null, text: null })).toBe('original')
    expect(decide({ byHash: none, byId: found, image: img(1), text: { equal: true, missing: [] } })).not.toBe('original')
  })

  it('levels of a copy', () => {
    expect(decide({ byHash: none, byId: null, image: null, text: null })).toBe('not_found')
    expect(decide({ byHash: none, byId: found, image: null, text: null })).toBe('no_compare')
    expect(decide({ byHash: none, byId: found, image: img(0.97), text: { equal: true, missing: [] } })).toBe('content_match')
    expect(decide({ byHash: none, byId: found, image: img(0.97), text: null })).toBe('similar')
    expect(decide({ byHash: none, byId: found, image: img(0.85), text: null })).toBe('similar')
    expect(decide({ byHash: none, byId: found, image: img(0.6), text: null })).toBe('mismatch')
  })

  it('a copied QR on another certificate is a mismatch: a field differs, or the text differs', () => {
    expect(decide({ byHash: none, byId: found, image: img(0.95, false), text: null })).toBe('mismatch')
    expect(decide({ byHash: none, byId: found, image: img(0.99), text: { equal: false, missing: ['ธนกร ใจดี'] } })).toBe('mismatch')
  })
})

describe('printedFields', () => {
  const line = (text: string, y: number) => ({ text, box: { x0: 0.3, y0: y, x1: 0.8, y1: y + 0.04 } })
  const cert = { recipient_name: 'ธนกร ใจดี', activity_name: 'ค่ายเขียนโปรแกรม', institution: { name: 'วิทยาลัยเทคโนโลยีตัวอย่าง' } }
  // The "modern" template: the institution wraps onto two lines, and everything is somewhere else than on "classic".
  const modern = [
    line('วิทยาลัยเทคโนโลยีตั', 0.1), line('วอย่าง', 0.15), line('เกียรติบัตร', 0.14), line('ธนกร ใจดี', 0.27), line('ได้เข้าร่วม', 0.41),
    line('ค่ายเขียนโปรแกรม', 0.46), line('ให้ไว้ ณ วันที่ 16 ตุลาคม 2569', 0.54), line('(รศ.ดร.สมหญิง ใจงาม)', 0.75), line('ตรวจสอบเกียรติบัตรนี้ได้ที่', 0.83),
    line('https://x.test/verify/00000000-0000-4000-8000-0000000000c1', 0.86), line('รหัสเกียรติบัตร 00000000-0000-4000-8000-0000000000c1', 0.89),
  ]

  it('takes every line down to the date, and the code, from where this certificate prints them', () => {
    const f = printedFields(modern, cert)
    expect(f.map((r) => r.name)).toEqual([
      'สถาบันผู้ออก', 'สถาบันผู้ออก', 'ข้อความบนเกียรติบัตร', 'ผู้รับ', 'ข้อความบนเกียรติบัตร', 'ชื่อกิจกรรม/หลักสูตร', 'วันที่ออก', 'รหัสเกียรติบัตร',
    ])
    expect(f[3]!.box).toEqual(modern[3]!.box)
  })

  it('still checks the name when its owner hides it', () => {
    expect(printedFields(modern, { ...cert, recipient_name: null })[3]).toEqual({ name: 'ข้อความบนเกียรติบัตร', box: modern[3]!.box })
  })

  it('a design of the institution prints only the name: the usual places are checked as well', () => {
    expect(printedFields([line('ธนกร ใจดี', 0.5)], cert)).toEqual([{ name: 'ผู้รับ', box: line('', 0.5).box }, ...FIELDS])
    expect(printedFields([], null)).toEqual(FIELDS)
  })
})

describe('codeAreas (D-081)', () => {
  // Pattern corners of the template's QR code (110 pt at x 692, y 445 on 842×595), at 2×.
  const corners = [{ x: 1400, y: 906 }, { x: 1588, y: 906 }, { x: 1400, y: 1094 }]
  const page = { width: 1684, height: 1190 }
  it('covers the whole QR code, and the printed link and code only when the page has them', () => {
    const [qr, lines] = codeAreas(corners, page, true)
    expect(qr!.x0 * 1684).toBeLessThan(1400)
    expect(qr!.x1 * 1684).toBeGreaterThan(1588)
    expect(qr!.y1 * 1190).toBeGreaterThan(1094)
    // baselines of the two lines (render.ts: 74 and 56 pt from the bottom), 10 pt type
    for (const y of [74, 56]) {
      expect(lines!.y0).toBeLessThan((595 - y - 10) / 595)
      expect(lines!.y1).toBeGreaterThan((595 - y + 3) / 595)
    }
    expect(codeAreas(corners, page, false)).toHaveLength(1)
  })
})

describe('fetchOriginal', () => {
  const body = new TextEncoder().encode('%PDF-original')
  const res = (b: BodyInit | null, status = 200) => Promise.resolve(new Response(b, { status }))

  it('asks our API with the ticket of the check, and accepts only a file whose hash matches the chain', async () => {
    const { fetchOriginal } = await import('./original')
    const { sha256Hex } = await import('./hash')
    const hash = await sha256Hex(body)
    const fetchMock = vi.spyOn(globalThis, 'fetch')

    fetchMock.mockImplementationOnce(() => res(body))
    const o = await fetchOriginal('t1', hash)
    expect(o.ok && Array.from(o.bytes)).toEqual(Array.from(body))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/api\/original-file$/)
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ doc_hash: hash, ticket: 't1' })

    fetchMock.mockReset().mockImplementation(() => res('{"error":"ticket_invalid"}', 403))
    expect(await fetchOriginal('t1', hash)).toEqual({ ok: false, code: 'original_unavailable' })

    fetchMock.mockReset().mockImplementation(() => res(new TextEncoder().encode('%PDF-tampered')))
    expect(await fetchOriginal('t1', hash)).toEqual({ ok: false, code: 'original_mismatch' })

    fetchMock.mockReset().mockImplementation(() => Promise.reject(new TypeError('offline')))
    expect(await fetchOriginal('t1', hash)).toEqual({ ok: false, code: 'original_unavailable' })
    fetchMock.mockRestore()
  })
})
