import { describe, expect, it, vi } from 'vitest'
import { certificateUrl } from '../../services/certificates'
import { signedUrl, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { canPick, docKey, docMark, docsOf, docStatus, docUrl, saveDoc, showDocs, type Doc } from './docs'

vi.mock('../../services/portfolio', () => ({ signedUrl: vi.fn() }))
vi.mock('../../services/certificates', () => ({ certificateUrl: vi.fn(async (id: string) => ({ ok: true, data: `https://signed/cert/${id}` })) }))

const cert = (id: string, over: Partial<ReceivedCert> = {}) =>
  ({ id, activity_name: `ใบ ${id}`, status: 'verified', issued_at: '2026-10-01T00:00:00Z', institution_name: 'วิทยาลัยตัวอย่าง', ...over }) as ReceivedCert
const item = (id: string, over: Partial<PortfolioItem> = {}) =>
  ({ id, title: `งาน ${id}`, file_url: `u1/${id}.pdf`, mime_type: 'application/pdf', size_bytes: 1, is_public: true, created_at: '2026-10-02T00:00:00Z', ...over }) as PortfolioItem
const all = { mark: '' as const, q: '', sort: 'newest' as const }

describe('docsOf', () => {
  it('shows a verified upload once and hides certificates that failed', () => {
    const docs = docsOf([cert('a'), cert('b', { status: 'failed' }), cert('c')],
      [item('p', { review_status: 'verified', certificate: { id: 'c', status: 'verified' } as PortfolioItem['certificate'] })])
    expect(docs.map(docKey)).toEqual(['cert-a', 'item-p'])
  })
})

describe('showDocs', () => {
  const docs = docsOf(
    [cert('old', { activity_name: 'ขยะ', issued_at: '2026-01-01T00:00:00Z' }), cert('wait', { activity_name: 'กีฬา', status: 'pending', issued_at: null, created_at: '2026-12-01T00:00:00Z' }), cert('gone', { activity_name: 'คณิต', status: 'revoked' })],
    [item('p', { title: 'Robot' })],
  )
  const keys = (o: Partial<Parameters<typeof showDocs>[1]>) => showDocs(docs, { ...all, ...o }).map(docKey)
  it('sorts by issue or upload date, or by Thai name', () => {
    expect(keys({})).toEqual(['cert-wait', 'item-p', 'cert-gone', 'cert-old'])
    expect(keys({ sort: 'oldest' })).toEqual(['cert-old', 'cert-gone', 'item-p', 'cert-wait'])
    expect(keys({ sort: 'name' }).filter((k) => k !== 'item-p')).toEqual(['cert-wait', 'cert-old', 'cert-gone'])
  })
  it('searches title and institution, whatever the case, and filters by status', () => {
    expect(keys({ q: ' robot ' })).toEqual(['item-p'])
    expect(keys({ q: 'วิทยาลัย' })).toHaveLength(3)
    expect(keys({ mark: 'unknown' })).toEqual(['cert-wait', 'item-p'])
    expect(keys({ mark: 'revoked' })).toEqual(['cert-gone'])
  })
})

it('says each status in the words of GLOSSARY.md, and only finished documents can be picked', () => {
  const c = (status: ReceivedCert['status']): Doc => ({ kind: 'cert', cert: cert('x', { status }) })
  const i = (review_status: PortfolioItem['review_status']): Doc => ({ kind: 'item', item: item('x', { review_status }) })
  expect([c('verified'), c('pending'), c('revoked'), i('verified'), i('pending'), i('rejected')].map(docStatus))
    .toEqual(['ผ่านการยืนยัน', 'กำลังบันทึกลงบล็อกเชน', 'ถูกเพิกถอน', 'ผ่านการยืนยัน', 'รอตรวจสอบยืนยัน', 'ไม่ผ่านการตรวจสอบ'])
  expect([c('verified'), c('pending'), c('revoked'), i('pending')].map(canPick)).toEqual([true, false, true, true])
})

it('says an upload is revoked when its on-chain certificate is, whatever its review', () => {
  const up = (review_status: PortfolioItem['review_status']): Doc =>
    ({ kind: 'item', item: item('x', { review_status, certificate: { id: 'c', status: 'revoked' } as PortfolioItem['certificate'] }) })
  for (const d of [up('verified'), up('pending'), up('rejected')]) {
    expect(docMark(d)).toBe('revoked')
    expect(docStatus(d)).toBe('ถูกเพิกถอน')
  }
})

describe('files', () => {
  it('asks for a new link each time: of the certificate once its file is stored, else of the upload', async () => {
    vi.mocked(signedUrl).mockResolvedValue({ ok: true, data: 'https://signed/x' })
    expect(await docUrl({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy' }) })).toEqual({ ok: true, data: 'https://signed/cert/a' })
    expect(signedUrl).not.toHaveBeenCalled()
    await docUrl({ kind: 'item', item: item('p') })
    await docUrl({ kind: 'item', item: item('p') })
    expect(signedUrl).toHaveBeenCalledTimes(2)
  })
  it('uses the on-chain copy of a verified upload', async () => {
    vi.mocked(signedUrl).mockClear()
    const certificate = { id: 'c', status: 'verified', ipfs_cid: 'bafy' } as PortfolioItem['certificate']
    expect(await docUrl({ kind: 'item', item: item('p', { certificate }) })).toEqual({ ok: true, data: 'https://signed/cert/c' })
    expect(signedUrl).not.toHaveBeenCalled()
  })
  it('saves under the title, with the extension of the file type', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x')))
    URL.createObjectURL = vi.fn(() => 'blob:x')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    for (const [mime_type, name] of [['image/png', 'ใบ a.png'], ['image/jpeg', 'ใบ a.jpg'], ['application/pdf', 'ใบ a.pdf']]) {
      expect(await saveDoc({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy', mime_type }) })).toEqual({ ok: true, data: undefined })
      expect((click.mock.contexts.at(-1) as HTMLAnchorElement).download).toBe(name)
    }
    click.mockRestore()
    vi.unstubAllGlobals()
  })
  it('reports a download that did not work', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    expect(await saveDoc({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy' }) })).toEqual({ ok: false, code: 'file_unavailable' })
    expect(await saveDoc({ kind: 'cert', cert: cert('a') })).toEqual({ ok: false, code: 'file_unavailable' })
    vi.mocked(certificateUrl).mockResolvedValueOnce({ ok: false, code: 'not_found' })
    expect(await saveDoc({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy' }) })).toEqual({ ok: false, code: 'not_found' })
    vi.unstubAllGlobals()
  })
})
