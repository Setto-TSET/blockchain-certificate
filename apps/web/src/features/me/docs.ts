import { markOf, type DocMark } from '../../components/CertThumb'
import type { Result } from '../auth/session'
import { signedUrl, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

/** One card of the folder: a certificate from an institution, or a file the person uploaded. */
export type Doc = { kind: 'cert'; cert: ReceivedCert } | { kind: 'item'; item: PortfolioItem }
export type Sort = 'newest' | 'oldest' | 'name'
export const MAX_SHARE = 20 // share-link API limit

/** Also the value of ?doc= in the address. */
export const docKey = (d: Doc) => (d.kind === 'cert' ? `cert-${d.cert.id}` : `item-${d.item.id}`)
export const docTitle = (d: Doc) => (d.kind === 'cert' ? d.cert.activity_name : d.item.title)
export const docSource = (d: Doc) => (d.kind === 'cert' ? d.cert.institution_name : 'อัปโหลดเอง')
export const docDate = (d: Doc) => (d.kind === 'cert' ? d.cert.issued_at ?? d.cert.created_at : d.item.created_at) ?? null
export const docMime = (d: Doc) => (d.kind === 'cert' ? d.cert.mime_type : d.item.mime_type) ?? null

/** An upload can be linked to a certificate with the same file (D-047), also one an institution issued and later revoked. */
const revokedOnChain = (d: Doc) => d.kind === 'item' && d.item.certificate?.status === 'revoked'

/** Uploaded files are reviewed by platform staff (D-046). */
export function docMark(d: Doc): DocMark {
  if (d.kind === 'cert') return markOf(d.cert.status)
  if (revokedOnChain(d)) return 'revoked'
  return d.item.review_status === 'verified' ? 'ok' : d.item.review_status === 'rejected' ? 'revoked' : 'unknown'
}
export function docStatus(d: Doc): string {
  const mark = docMark(d)
  if (mark === 'ok') return 'ผ่านการยืนยัน'
  if (revokedOnChain(d)) return 'ถูกเพิกถอน'
  if (d.kind === 'cert') return mark === 'revoked' ? 'ถูกเพิกถอน' : 'กำลังบันทึกลงบล็อกเชน'
  return mark === 'revoked' ? 'ไม่ผ่านการตรวจสอบ' : 'รอตรวจสอบยืนยัน'
}

/** The on-chain record of an uploaded file, once it is there (D-047). */
export const anchorOf = (d: Doc) => (d.kind === 'item' && d.item.certificate?.status === 'verified' ? d.item.certificate : null)
export const canPick = (d: Doc) => d.kind === 'item' || d.cert.status === 'verified' || d.cert.status === 'revoked'

/** A verified upload is shown once, as the upload; a certificate that failed to reach the blockchain is not shown. */
export function docsOf(certs: ReceivedCert[], items: PortfolioItem[]): Doc[] {
  const anchored = new Set(items.map((i) => i.certificate?.id))
  return [
    ...certs.filter((c) => c.status !== 'failed' && !anchored.has(c.id)).map((cert): Doc => ({ kind: 'cert', cert })),
    ...items.map((item): Doc => ({ kind: 'item', item })),
  ]
}

export function showDocs(docs: Doc[], { mark, q, sort }: { mark: '' | DocMark; q: string; sort: Sort }): Doc[] {
  const text = q.trim().toLowerCase()
  const time = (d: Doc) => Date.parse(docDate(d) ?? '') || 0
  return docs
    .filter((d) => (!mark || docMark(d) === mark) && (!text || `${docTitle(d)} ${docSource(d)}`.toLowerCase().includes(text)))
    .sort((a, b) => (sort === 'name' ? docTitle(a).localeCompare(docTitle(b), 'th') : sort === 'oldest' ? time(a) - time(b) : time(b) - time(a)))
}

/** The IPFS copy where there is one (the exact bytes the verify page accepts), otherwise a new short-lived link to the owner's file. */
export function docUrl(d: Doc): Promise<Result<string>> {
  const cid = d.kind === 'cert' ? d.cert.ipfs_cid : anchorOf(d)?.ipfs_cid
  if (cid) return Promise.resolve({ ok: true, data: `${gateway}/${cid}` })
  return d.kind === 'item' ? signedUrl(d.item.file_url) : Promise.resolve({ ok: false, code: 'file_unavailable' })
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' }

/** Saves the document under its own name. */
export async function saveDoc(d: Doc): Promise<Result> {
  const url = await docUrl(d)
  if (!url.ok) return url
  try {
    const res = await fetch(url.data)
    if (!res.ok) return { ok: false, code: 'file_unavailable' }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await res.blob())
    a.download = `${docTitle(d)}.${EXT[docMime(d) ?? ''] ?? 'pdf'}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    return { ok: true, data: undefined }
  } catch {
    return { ok: false, code: 'file_unavailable' }
  }
}
