import { DEMO } from '../lib/demo'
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

export async function listLibrary(input: { view: 'active' | 'trash'; source?: FileSource; kind?: FileKind; q?: string }): Promise<LibraryFile[]> {
  if (DEMO) return []
  const r = await callApi<{ files: LibraryFile[] }>('admin-files', input)
  if (!r.ok) throw new Error(r.code)
  return r.data.files
}

export function manageLibraryFile(source: FileSource, id: string, action: 'delete' | 'restore' | 'open'): Promise<Result<{ id: string; action: string; url?: string }>> {
  return callApi('manage-file', { source, id, action })
}
