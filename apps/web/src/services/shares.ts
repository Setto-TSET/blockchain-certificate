import { DEMO } from '../lib/demo'
import type { Result } from '../features/auth/session'
import { callApi, callPublicApi } from './api'

// D-041 share links for single portfolio files.
export type ShareLink = { id: string; url: string; expires_at: string | null; revoked_at: string | null; view_count: number; created_at: string; last_viewed_at: string | null }
export type SharedFile = { kind?: 'file'; title: string; mime_type: string | null; size_bytes: number; created_at: string | null; owner_name: string; url: string; expires_at: string | null }
/** Blockchain and storage codes of a certificate; only the owner's share link gives them out (D-081). */
export type CertCodes = { cert_uid: string; tx_hash_issue: string | null; tx_hash_revoke: string | null; issuer_wallet: string | null; contract_address: string | null; ipfs_cid: string | null }
/** Book fig 32 (D-042): several documents behind one link. */
export type SharedBundle = {
  kind: 'bundle'; owner_name: string; expires_at: string | null
  files: { id: string; title: string; mime_type: string | null; size_bytes: number; created_at: string | null; url: string }[]
  certificates: { id: string; activity_name: string; institution_name: string; status: 'verified' | 'revoked'; url: string | null; mime_type: string | null; codes?: CertCodes }[] // codes: missing only while an older API is still live
}

export async function listShareLinks(item_id: string): Promise<ShareLink[]> {
  if (DEMO) return []
  const r = await callApi<{ links: ShareLink[] }>('share-link', { action: 'list', item_id })
  if (!r.ok) throw new Error(r.code)
  return r.data.links
}
export async function listCertShareLinks(cert_id: string): Promise<ShareLink[]> {
  if (DEMO) return []
  const r = await callApi<{ links: ShareLink[] }>('share-link', { action: 'list_cert', cert_id })
  if (!r.ok) throw new Error(r.code)
  return r.data.links
}
export function createShareLink(item_id: string, expires_in_days: 7 | 30 | null): Promise<Result<{ id: string; url: string; expires_at: string | null }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('share-link', { action: 'create', item_id, expires_in_days })
}
export function revokeShareLink(id: string): Promise<Result<{ id: string }>> {
  return callApi('share-link', { action: 'revoke', id })
}
export function createBundleShare(item_ids: string[], cert_ids: string[], expires_in_days: 7 | 30 | null): Promise<Result<{ id: string; url: string; expires_at: string | null }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('share-link', { action: 'create_bundle', item_ids, cert_ids, expires_in_days })
}
export function openSharedFile(token: string): Promise<Result<SharedFile | SharedBundle>> {
  return callPublicApi('shared-file', { token })
}
