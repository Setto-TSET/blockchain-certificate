import { DEMO, demo } from '../lib/demo'
import { markDataChanged } from '../lib/freshness'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import { callApiForm, callApiFormProgress } from './api'
import type { CertStatus } from './certificates'

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // same as apps/api scan.ts (Vercel body limit, D-027)
export const ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg'
const BUCKET = 'portfolio'

export type PortfolioItem = {
  id: string; title: string; file_url: string; mime_type: string | null; size_bytes: number; is_public: boolean; created_at: string | null
  review_status?: string; reviewed_by_label?: string | null; reviewed_at?: string | null; review_note?: string | null
  /** D-047: the on-chain record once staff verified the file. */
  certificate?: AnchoredCert | null
}
export type AnchoredCert = { id: string; cert_uid: string; status: CertStatus; ipfs_cid: string | null; tx_hash_issue: string | null; doc_hash: string }
export type ReceivedCert = { id: string; activity_name: string; status: CertStatus; issued_at: string | null; institution_name: string; ipfs_cid?: string | null; cert_uid?: string | null; mime_type?: string | null
  created_at?: string | null; revoked_at?: string | null; revoke_reason?: string | null
}

export function uploadPortfolioFile(file: File, title: string, onProgress?: (pct: number) => void): Promise<Result<{ id: string; path: string }>> {
  if (DEMO) return demo.uploadPortfolioFile(file, title, onProgress)
  const form = new FormData()
  form.set('file', file)
  form.set('context', 'portfolio')
  form.set('title', title)
  return onProgress ? callApiFormProgress('upload-file', form, onProgress) : callApiForm('upload-file', form)
}

export async function listPortfolio(userId: string): Promise<PortfolioItem[]> {
  if (DEMO) return demo.listPortfolio()
  const { data, error } = await supabase
    .from('portfolio_items')
    .select('id, title, file_url, mime_type, size_bytes, is_public, created_at, review_status, reviewed_by_label, reviewed_at, review_note, certificate:certificates!portfolio_items_certificate_id_fkey(id, cert_uid, status, ipfs_cid, tx_hash_issue, doc_hash)')
    .eq('student_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  // The certificate embed is a new FK (0021) the generated types do not describe yet; its shape is fixed by the select above.
  return data.map((r) => ({ ...r, title: r.title ?? '', is_public: r.is_public ?? false, certificate: r.certificate as unknown as AnchoredCert | null }))
}

/** RLS "student read own" returns only certificates issued to the signed-in user. */
export async function listReceived(userId: string): Promise<ReceivedCert[]> {
  if (DEMO) return demo.listReceived()
  const { data, error } = await supabase
    .from('certificates')
    .select('id, activity_name, status, issued_at, ipfs_cid, cert_uid, mime_type, created_at, revoked_at, revoke_reason, institutions(name)')
    .eq('student_id', userId)
    .order('issued_at', { ascending: false })
  if (error) throw error
  return data.map(({ institutions, ...r }) => ({ ...r, institution_name: institutions?.name ?? '' }))
}

/** Private bucket (0006): files open through a short-lived signed URL. */
export async function signedUrl(path: string): Promise<Result<string>> {
  if (DEMO) return demo.signedUrl()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
  return error || !data ? { ok: false, code: 'not_found' } : { ok: true, data: data.signedUrl }
}

export async function setItemPublic(id: string, isPublic: boolean): Promise<Result> {
  if (DEMO) return demo.setItemPublic(id, isPublic)
  const { data, error } = await supabase.from('portfolio_items').update({ is_public: isPublic }).eq('id', id).select('id')
  markDataChanged()
  if (error) return { ok: false, code: 'internal_error' }
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, code: 'forbidden' }
}

/** File first, then the row: a failed row delete leaves a row pointing at nothing, which the list shows and can retry. */
export async function deletePortfolioItem(item: PortfolioItem): Promise<Result> {
  if (DEMO) return demo.deletePortfolioItem(item.id)
  const file = await supabase.storage.from(BUCKET).remove([item.file_url])
  if (file.error) return { ok: false, code: 'internal_error' }
  const { error } = await supabase.from('portfolio_items').delete().eq('id', item.id)
  markDataChanged()
  return error ? { ok: false, code: 'internal_error' } : { ok: true, data: undefined }
}
