import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import { callApi } from './api'
import type { InstStatus } from './institutions'

export type AdminInstitution = {
  id: string; name: string; address: string; contact_email: string | null; website: string | null
  status: InstStatus; created_at: string | null; approved_at: string | null
  /** The open verification request, if any (0001 verification_requests). */
  request: { id: string; created_at: string | null } | null
}
export type ApprovalResult = { id: string; status: 'approved' | 'suspended'; tx_hash: string | null }

/** Staff read institutions and verification_requests through RLS "staff read" (0001); writes go through the API. */
export async function listInstitutionsForAdmin(status?: InstStatus): Promise<AdminInstitution[]> {
  if (DEMO) return demo.adminInstitutions(status)
  let q = supabase
    .from('institutions')
    .select('id, name, address, contact_email, website, status, created_at, approved_at, verification_requests(id, status, created_at)')
    .order('created_at', { ascending: false })
    .limit(200)
  if (status) q = q.eq('status', status)
  const { data, error } = await q
  if (error) throw error
  return data.map(({ verification_requests, ...i }) => {
    const open = verification_requests.find((r) => r.status === 'pending')
    return { ...i, request: open ? { id: open.id, created_at: open.created_at } : null }
  })
}

/** approve-institution (docs/api.md): approve = false stops the institution (0001 has no "rejected" status, D-030). */
export function setInstitutionApproval(institution_id: string, approve: boolean, reason?: string): Promise<Result<ApprovalResult>> {
  if (DEMO) return demo.setInstitutionApproval(institution_id, approve)
  return callApi('approve-institution', reason ? { institution_id, approve, reason } : { institution_id, approve })
}
