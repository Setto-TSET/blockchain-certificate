import type { Result } from '../../auth/session'
import type { VerifyBatchResult, VerifyResult } from '../../../services/verify'
import { sha256Hex } from './hash'
import { affineFrom3, applyFit, compareImages, refine, toGray, WORK_WIDTH, type ImageCompare } from './image'
import { intake, IntakeError, type Item, type Kind, type Skip } from './intake'
import { fetchOriginal, type OriginalError } from './original'
import { readQr, type QrHit } from './qr'
import { decode, resize, warp, type Page, type Raster } from './raster'
import { printedFields } from './template'
import { compareText, idFromText, type TextCompare } from './text'
import { chainAnswer, decide, type Level } from './verdict'

/**
 * /verify for any file (D-035): hash every file in the browser, read the QR code (or printed id) of each, ask the
 * API about all of them in one request, then compare each modified copy with its original from IPFS.
 */
export type Outcome = {
  name: string
  kind: Kind
  level: Level
  chain: VerifyResult | null
  image: ImageCompare | null
  text: TextCompare | null
  /** Why a copy could not be compared, when level is 'no_compare'. */
  reason: OriginalError | 'not_aligned' | null
  /** Preview (data: URL) of the copy lined up on the original; the original is only shown with its codes blurred (D-081). */
  preview: { copy: string } | null
}

export type Checked = { outcomes: Outcome[]; skipped: Skip[] }
type Ask = (b: { doc_hashes: string[]; ids: string[] }) => Promise<Result<VerifyBatchResult>>

const PREVIEW_WIDTH = 842

export function toDataUrl(img: Raster, w: number): string {
  const r = resize(img, w)
  const c = document.createElement('canvas')
  c.width = r.width
  c.height = r.height
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0)
  return c.toDataURL('image/jpeg', 0.85)
}

/** Put the copy on the original's frame: a PDF of the same page shape just scales; a photo is warped by its QR code. */
function align(original: Page, oq: QrHit | null, copy: Page, cq: QrHit | null, copyKind: Kind): Raster | null {
  const { width: W, height: H } = original.image
  const sameShape = Math.abs(copy.image.width / copy.image.height - W / H) < 0.01
  if (copyKind === 'pdf' && sameShape) return resize(copy.image, W)
  if (!oq || !cq) return null
  try {
    return warp(copy.image, affineFrom3(cq.corners, oq.corners), W, H)
  } catch {
    return null
  }
}

type Read = { page: Page; qr: QrHit | null }
type OriginalPage = Read | { error: OriginalError }

/** Null when the copy cannot be lined up with the original. */
export function compareCopy(original: Read, copy: Read, kind: Kind, certificate: Parameters<typeof printedFields>[1]): { image: ImageCompare; lined: Raster } | null {
  const lined = align(original.page, original.qr, copy.page, copy.qr, kind)
  if (!lined) return null
  const a = toGray(original.page.image)
  const b = toGray(lined)
  const fit = refine(a, b)
  const { width } = original.page.image
  const image = compareImages(a, applyFit(b, fit), printedFields(original.page.lines, certificate), {
    original: toGray(original.page.image, width),
    copy: applyFit(toGray(lined, width), fit, width / WORK_WIDTH),
  })
  return { image, lined }
}

export async function checkFiles(files: File[], ask: Ask, onStep: (s: string) => void = () => {}): Promise<Result<Checked>> {
  let items: Item[]
  let skipped: Skip[]
  try {
    ;({ items, skipped } = intake(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))))
  } catch (e) {
    if (e instanceof IntakeError) return { ok: false, code: e.code }
    throw e
  }
  if (!items.length) return { ok: false, code: skipped.length ? 'verify_file_unsupported' : 'verify_file_required' }

  onStep('กำลังอ่านไฟล์…')
  const read = await Promise.all(
    items.map(async (it) => {
      const hash = await sha256Hex(it.bytes)
      // A damaged file still gets its hash checked; it just cannot be compared.
      const page = await decode(it.bytes, it.kind).catch(() => null)
      const qr = page ? readQr(page.image) : null
      const id = qr?.id ?? (page?.text ? idFromText(page.text) : null)
      return { it, hash, page, qr, id }
    }),
  )

  onStep('กำลังตรวจสอบกับบล็อกเชน…')
  const ids = [...new Set(read.map((r) => r.id).filter((x): x is string => x !== null))]
  const answer = await ask({ doc_hashes: read.map((r) => r.hash), ids })
  if (!answer.ok) return answer

  onStep('กำลังเทียบกับต้นฉบับ…')
  const originals = new Map<string, Promise<OriginalPage>>()
  const original = (cid: string, docHash: string) => {
    let p = originals.get(cid)
    if (!p) {
      p = fetchOriginal(cid, docHash).then(async (o) => {
        if (!o.ok) return { error: o.code }
        const page = await decode(o.bytes, 'pdf')
        return { page, qr: readQr(page.image) }
      })
      originals.set(cid, p)
    }
    return p
  }

  const outcomes: Outcome[] = []
  for (const [i, r] of read.entries()) {
    const byHash = answer.data.hashes[i] ?? null
    const byId = r.id ? (answer.data.ids[ids.indexOf(r.id)] ?? null) : null
    const base = { name: r.it.name, kind: r.it.kind, image: null, text: null, reason: null, preview: null }
    const exact = byHash && byHash.status !== 'unverified'
    const cid = byId?.certificate?.ipfs_cid
    if (exact || !byId || byId.status === 'unverified' || !r.page || !cid || !byId.chain) {
      const e = { byHash, byId, image: null, text: null }
      outcomes.push({ ...base, level: decide(e), chain: chainAnswer(e), reason: !exact && byId && byId.status !== 'unverified' ? 'original_unavailable' : null })
      continue
    }
    const o = await original(cid, byId.chain.doc_hash)
    if ('error' in o) {
      outcomes.push({ ...base, level: 'no_compare', chain: byId, reason: o.error })
      continue
    }
    const compared = compareCopy(o, { page: r.page, qr: r.qr }, r.it.kind, byId.certificate)
    if (!compared) {
      outcomes.push({ ...base, level: 'no_compare', chain: byId, reason: 'not_aligned' })
      continue
    }
    const { image, lined } = compared
    const text = r.it.kind === 'pdf' && r.page.text && o.page.text ? compareText(o.page.text, r.page.text) : null
    const e = { byHash, byId, image, text }
    outcomes.push({
      ...base,
      level: decide(e),
      chain: chainAnswer(e),
      image,
      text,
      preview: { copy: toDataUrl(lined, PREVIEW_WIDTH) },
    })
  }
  return { ok: true, data: { outcomes, skipped } }
}
