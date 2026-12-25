import { DEMO } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import type { Result } from '../features/auth/session'
import { callApi } from './api'

// D-039 file library: staff cannot read portfolio_items through RLS, so the list comes from apps/api (service role).
export type FileSource = 'ipfs' | 'storage'
export type FileKind = 'pdf' | 'image' | 'other'
export type LibraryFile = {
  id: string; source: FileSource; name: string; kind: FileKind; mime: string | null; size_bytes: number | null
  owner: string; institution: string | null; cert_status: string | null; created_at: string | null
  deleted_at: string | null; purge_at: string | null; deletable: boolean
}

/** The API asks for more, but the database may stop at 1,000 rows (supabase/config.toml max_rows): this many of one source may have older ones behind them. */
export const LIBRARY_LIMIT = 1000
/** The newest files of both sources. */
export async function listLibrary(view: 'active' | 'trash'): Promise<LibraryFile[]> {
  if (DEMO) return demoStaff.library(view)
  const r = await callApi<{ files: LibraryFile[] }>('admin-files', { view })
  if (!r.ok) throw new Error(r.code)
  return r.data.files
}

export function manageLibraryFile(source: FileSource, id: string, action: 'delete' | 'restore' | 'open'): Promise<Result<{ id: string; action: string; url?: string }>> {
  if (DEMO) return demoStaff.manageFile(id, action)
  return callApi('manage-file', { source, id, action })
}
