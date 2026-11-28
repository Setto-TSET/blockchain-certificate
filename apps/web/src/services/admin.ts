import { DEMO, demo, demoFixtures } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import { callApi } from './api'
import type { InstStatus } from './institutions'

export type AdminInstitution = {
  id: string; name: string; address: string; contact_email: string | null; website: string | null
  status: InstStatus; created_at: string | null; approved_at: string | null; logo_url?: string | null
  /** null = never registered as an issuer on chain (e.g. seeded straight to approved); issuing fails until approved again. */
  wallet_address?: string | null
  /** The open verification request, if any (0001 verification_requests). */
  request: { id: string; created_at: string | null } | null
}
export type ApprovalResult = { id: string; status: 'approved' | 'suspended'; tx_hash: string | null }

/** Staff read institutions and verification_requests through RLS "staff read" (0001); writes go through the API. */
export async function listInstitutionsForAdmin(status?: InstStatus): Promise<AdminInstitution[]> {
  if (DEMO) return demo.adminInstitutions(status)
  let q = supabase
    .from('institutions')
    .select('id, name, address, contact_email, website, status, created_at, approved_at, logo_url, wallet_address, verification_requests(id, status, created_at)')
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

// ===== /admin/users and /admin/admins (D-037) — staff read profiles through RLS "staff read"; writes go through the API =====

type UserRole = import('../types/database').Database['public']['Enums']['user_role']
export type AdminUser = {
  id: string; name: string; email: string; role: UserRole; is_active: boolean; created_at: string | null; last_seen_at: string | null
  avatar_url?: string | null; verified_at?: string | null; university?: string | null; verified_by_label?: string | null
}

export async function listUsers(opts: { search?: string; role?: UserRole } = {}): Promise<AdminUser[]> {
  if (DEMO) return demoFixtures.people().map(({ profile: p, joined_at }) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: null })).filter((u) => (!opts.role || u.role === opts.role) && (!opts.search || `${u.name} ${u.email}`.includes(opts.search.trim())))
  let q = supabase
    .from('profiles')
    .select('id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, university, verified_by_label')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(300)
  if (opts.role) q = q.eq('role', opts.role)
  const s = opts.search?.trim().replace(/[%_,()]/g, ' ')
  if (s) q = q.or(`email.ilike.%${s}%,first_name.ilike.%${s}%,last_name.ilike.%${s}%`)
  const { data, error } = await q
  if (error) throw error
  return data.map(({ first_name, last_name, ...u }) => ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email }))
}

export async function listStaff(): Promise<AdminUser[]> {
  if (DEMO) return demoFixtures.people().map(({ profile: p, joined_at }) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: null })).filter((u) => u.role === 'platform_admin' || u.role === 'super_admin')
  const { data, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, email, role, is_active, created_at, last_seen_at')
    .in('role', ['platform_admin', 'super_admin'])
    .is('deleted_at', null)
    .order('role', { ascending: false })
  if (error) throw error
  return data.map(({ first_name, last_name, ...u }) => ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email }))
}

/** Book figs 45–48: members waiting for staff verification (not yet verified, not rejected, still active). */
export async function listVerifyQueue(): Promise<AdminUser[]> {
  if (DEMO) return []
  const { data, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, university, verified_by_label')
    .in('role', ['learner', 'educator'])
    .is('verified_at', null)
    .is('verification_rejected_at', null)
    .is('deleted_at', null)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(60)
  if (error) throw error
  return data.map(({ first_name, last_name, ...u }) => ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email }))
}

/** manage-user (D-042): soft-delete an account, or answer a member's verification request. */
export function manageUser(input: { action: 'delete'; user_id: string } | { action: 'verify'; user_id: string; approve: boolean }): Promise<Result<{ user_id: string }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('manage-user', input)
}

/** Short display id from the book's cards ("ID : S001"): last 6 hex digits of the uuid. */
export const shortId = (id: string) => id.replace(/-/g, '').slice(-6).toUpperCase()

export function setUserSuspended(user_id: string, suspend: boolean, reason?: string): Promise<Result<{ user_id: string; is_active: boolean }>> {
  return callApi('suspend-user', reason ? { user_id, suspend, reason } : { user_id, suspend })
}

export function managePlatformAdmin(action: 'add' | 'remove', email: string): Promise<Result<{ user_id: string; role: UserRole; invited: boolean }>> {
  return callApi('manage-platform-admin', { action, email })
}

// ===== D-046 document review (uploaded files) =====
export type ReviewItem = {
  id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null
  owner_id: string; owner_name: string; owner_avatar: string | null; url: string | null
}
export async function listReviewQueue(): Promise<ReviewItem[]> {
  if (DEMO) return []
  const r = await callApi<{ items: ReviewItem[] }>('review-file', { action: 'list' })
  if (!r.ok) throw new Error(r.code)
  return r.data.items
}
export type AnchorOutcome = { certificate_id: string; status: string; tx_hash: string | null; cid: string | null; doc_hash: string }
export type ReviewOutcome = { id: string; review_status: 'verified' | 'rejected'; anchor?: AnchorOutcome; anchor_error?: string }
/** D-047: retry putting a verified file on chain. */
export function anchorFile(id: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('review-file', { action: 'anchor', id })
}
export function reviewFile(id: string, approve: boolean, note?: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('review-file', note ? { action: 'decide', id, approve, note } : { action: 'decide', id, approve })
}
