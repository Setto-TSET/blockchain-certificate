import { DEMO } from '../lib/demo'
import type { Result } from '../features/auth/session'
import { callApi, callPublicApi } from './api'

// D-038 share links for single portfolio files.
export type ShareLink = { id: string; url: string; expires_at: string | null; revoked_at: string | null; view_count: number; created_at: string; last_viewed_at: string | null }
export type SharedFile = { title: string; mime_type: string | null; size_bytes: number; created_at: string | null; owner_name: string; url: string; expires_at: string | null }

export async function listShareLinks(item_id: string): Promise<ShareLink[]> {
  if (DEMO) return []
  const r = await callApi<{ links: ShareLink[] }>('share-link', { action: 'list', item_id })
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
export function openSharedFile(token: string): Promise<Result<SharedFile>> {
  return callPublicApi('shared-file', { token })
}
