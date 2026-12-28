import { DEMO, demo } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import { ISSUED_STATUSES } from '../lib/labels'
import { CHECKED_ROLES, type MemberStatus } from '../lib/memberStatus'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import type { Database } from '../types/database'
import { callApi } from './api'
import type { InstStatus } from './institutions'
import { readAll } from './readAll'

export type AdminInstitution = {
  id: string; name: string; address: string; contact_email: string | null; website: string | null
  status: InstStatus; created_at: string | null; approved_at: string | null; logo_url?: string | null
  /** null = never registered as an issuer on chain (e.g. seeded straight to approved); issuing fails until approved again. */
  wallet_address?: string | null
  /** The open verification request, if any (0001 verification_requests). */
  request: { id: string; created_at: string | null } | null
}
export type ApprovalResult = { id: string; status: 'approved' | 'suspended'; tx_hash: string | null }

/** Every institution, newest first. Staff read institutions and verification_requests through RLS "staff read" (0001); writes go through the API. */
export async function listInstitutionsForAdmin(status?: InstStatus): Promise<AdminInstitution[]> {
  if (DEMO) return demo.adminInstitutions(status)
  const rows = await readAll((from, to) => {
    const q = supabase.from('institutions')
      .select('id, name, address, contact_email, website, status, created_at, approved_at, logo_url, wallet_address, verification_requests(id, status, created_at)', { count: 'exact' })
      // Not the platform's own issuer (0021): stopping it would show every document staff checked as revoked.
      .eq('is_platform', false)
    return (status ? q.eq('status', status) : q).order('created_at').order('id').range(from, to)
  })
  return rows.map(({ verification_requests, ...i }) => {
    const open = verification_requests.find((r) => r.status === 'pending')
    return { ...i, request: open ? { id: open.id, created_at: open.created_at } : null }
  }).reverse()
}

/** Certificates it issued (also those revoked later) and its active members, for the staff panel. */
export async function institutionCounts(id: string): Promise<{ certificates: number; members: number }> {
  if (DEMO) return demo.institutionCounts(id)
  const [certs, members] = await Promise.all([
    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('institution_id', id).in('status', ISSUED_STATUSES),
    supabase.from('institution_members').select('user_id', { count: 'exact', head: true }).eq('institution_id', id).eq('status', 'active'),
  ])
  for (const r of [certs, members]) if (r.error) throw r.error
  if (certs.count === null || members.count === null) throw new Error('list incomplete') // never a 0 for a number that is not known
  return { certificates: certs.count, members: members.count }
}

/** approve-institution (docs/api.md): approve = false stops the institution (0001 has no "rejected" status, D-030). */
export async function setInstitutionApproval(institution_id: string, approve: boolean, reason?: string): Promise<Result<ApprovalResult>> {
  if (DEMO) return demo.setInstitutionApproval(institution_id, approve)
  const r = await callApi<ApprovalResult>('approve-institution', reason ? { institution_id, approve, reason } : { institution_id, approve })
  // The catalogue's chain_pending is about certificates.
  return !r.ok && r.code === 'chain_pending' ? { ok: false, code: 'issuer_tx_pending' } : r
}

// ===== /admin/users and /admin/admins (D-037) — staff read profiles through RLS "staff read"; writes go through the API =====

type UserRole = Database['public']['Enums']['user_role']
export type AdminUser = {
  id: string; name: string; email: string; role: UserRole; is_active: boolean; created_at: string | null; last_seen_at: string | null
  avatar_url?: string | null; verified_at?: string | null; verification_rejected_at?: string | null; university?: string | null; verified_by_label?: string | null
}
const USER_COLS = 'id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, verification_rejected_at, university, verified_by_label'
const toUser = <T extends { first_name: string | null; last_name: string | null; email: string }>({ first_name, last_name, ...u }: T) =>
  ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email })

export const USERS_PER_PAGE = 25
export type UserFilter = { search: string; role: UserRole | ''; status: MemberStatus | ''; page: number }
/** `page` counts from 0 and is the one that was read: the last there is, when the one asked for is past the end. */
export type UserPage = { rows: AdminUser[]; total: number; page: number }

/** One page of accounts, newest first. Every word of the search must be in the name or the email. */
export async function listUsers({ search, role, status, page }: UserFilter): Promise<UserPage> {
  if (DEMO) return demoStaff.users({ search, role, status, page })
  const read = (at: number) => {
    let q = supabase.from('profiles').select(USER_COLS, { count: 'exact' }).is('deleted_at', null)
    if (role) q = q.eq('role', role)
    if (status) q = q.eq('is_active', status !== 'suspended')
    if (status === 'verified') q = q.not('verified_at', 'is', null)
    if (status === 'rejected' || status === 'pending') {
      q = q.in('role', CHECKED_ROLES).is('verified_at', null)
      q = status === 'pending' ? q.is('verification_rejected_at', null) : q.not('verification_rejected_at', 'is', null)
    }
    // Characters with a meaning in a filter or a pattern are left out.
    for (const w of search.replace(/[%_*,()"\\]/g, ' ').split(/\s+/).filter(Boolean)) q = q.or(`email.ilike.%${w}%,first_name.ilike.%${w}%,last_name.ilike.%${w}%`)
    return q.order('created_at', { ascending: false }).order('id').range(at * USERS_PER_PAGE, (at + 1) * USERS_PER_PAGE - 1)
  }
  let at = page
  let r = await read(at)
  if (at > 0 && (r.error ? r.error.code === 'PGRST103' : r.data.length === 0)) { // PGRST103: PostgREST's answer to a range past the end
    const first = await read(0)
    if (first.error) throw first.error
    if (first.count === null) throw new Error('list incomplete')
    at = Math.max(0, Math.ceil(first.count / USERS_PER_PAGE) - 1)
    r = at === 0 ? first : await read(at)
  }
  if (r.error) throw r.error
  if (r.count === null) throw new Error('list incomplete')
  return { rows: r.data.map(toUser), total: r.count, page: at }
}

/** One account whichever page it is on; null when there is none (or it was deleted, or the id is not an id). */
export async function getUser(id: string): Promise<AdminUser | null> {
  if (DEMO) return demoStaff.user(id)
  const { data, error } = await supabase.from('profiles').select(USER_COLS).eq('id', id).is('deleted_at', null).maybeSingle()
  if (error && error.code !== '22P02') throw error
  return data && toUser(data)
}

export async function listStaff(): Promise<AdminUser[]> {
  if (DEMO) return demoStaff.staff()
  const { data, error } = await supabase
    .from('profiles')
    .select(USER_COLS)
    .in('role', ['platform_admin', 'super_admin'])
    .is('deleted_at', null)
    .order('role', { ascending: false })
    .order('created_at')
  if (error) throw error
  return data.map(toUser)
}

/** Book figs 45–48: every member waiting for staff verification (not yet verified, not rejected, still active), longest waiting first. */
export async function listVerifyQueue(): Promise<AdminUser[]> {
  if (DEMO) return demoStaff.verifyQueue()
  const rows = await readAll((from, to) => supabase.from('profiles').select(USER_COLS, { count: 'exact' })
    .in('role', CHECKED_ROLES).is('verified_at', null).is('verification_rejected_at', null).is('deleted_at', null).eq('is_active', true)
    .order('created_at').order('id').range(from, to))
  return rows.map(toUser)
}

/**
 * Whether nobody has answered this request yet. The API takes a second answer to a member or an institution and replaces the first,
 * and rejecting an institution that was approved meanwhile stops it and revokes its right on chain. So look right before answering.
 */
export async function stillWaiting(kind: 'inst' | 'member', id: string): Promise<boolean> {
  if (DEMO) return demoStaff.stillWaiting(kind, id)
  if (kind === 'inst') {
    const { data, error } = await supabase.from('institutions').select('status').eq('id', id).maybeSingle()
    if (error) throw error
    return data?.status === 'pending'
  }
  const { data, error } = await supabase.from('profiles').select('verified_at, verification_rejected_at').eq('id', id).is('deleted_at', null).maybeSingle()
  if (error) throw error
  return data !== null && !data.verified_at && !data.verification_rejected_at
}

/** manage-user (D-042): soft-delete an account, or answer a member's verification request. */
export function manageUser(input: { action: 'delete'; user_id: string } | { action: 'verify'; user_id: string; approve: boolean }): Promise<Result<{ user_id: string }>> {
  if (DEMO) return demoStaff.manageUser(input)
  return callApi('manage-user', input)
}

/** Short display id from the book's cards ("ID : S001"): last 6 hex digits of the uuid. */
export const shortId = (id: string) => id.replace(/-/g, '').slice(-6).toUpperCase()

export function setUserSuspended(user_id: string, suspend: boolean, reason?: string): Promise<Result<{ user_id: string; is_active: boolean }>> {
  if (DEMO) return demoStaff.setSuspended(user_id, suspend)
  return callApi('suspend-user', reason ? { user_id, suspend, reason } : { user_id, suspend })
}

export function managePlatformAdmin(action: 'add' | 'remove', email: string): Promise<Result<{ user_id: string; role: UserRole; invited: boolean }>> {
  if (DEMO) return demoStaff.managePlatformAdmin(action, email)
  return callApi('manage-platform-admin', { action, email })
}

// ===== D-046 document review (uploaded files) =====
export type ReviewItem = {
  id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null
  owner_id: string; owner_name: string; owner_avatar: string | null; url: string | null
}
/** The API sends at most this many, longest waiting first; a full list may have more behind it. */
export const REVIEW_LIMIT = 100
export async function listReviewQueue(): Promise<ReviewItem[]> {
  if (DEMO) return demoStaff.reviewQueue()
  const r = await callApi<{ items: ReviewItem[] }>('review-file', { action: 'list' })
  if (!r.ok) throw new Error(r.code)
  return r.data.items
}
export type AnchorOutcome = { certificate_id: string; status: string; tx_hash: string | null; cid: string | null; doc_hash: string }
export type ReviewOutcome = { id: string; review_status: 'verified' | 'rejected'; anchor?: AnchorOutcome; anchor_error?: string }
/** The API answers 200 with the state of the certificate, also while the chain has not taken it. `anchor` is left only when it has. */
async function review(input: object): Promise<Result<ReviewOutcome>> {
  const r = await callApi<ReviewOutcome>('review-file', input)
  if (!r.ok || !r.data.anchor || !['pending', 'failed'].includes(r.data.anchor.status)) return r
  const { anchor, ...rest } = r.data
  return { ok: true, data: { ...rest, anchor_error: anchor.status === 'pending' ? 'chain_pending' : 'anchor_failed' } }
}
/** D-047: retry putting a verified file on chain. */
export async function anchorFile(id: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return demoStaff.anchorFile(id)
  const r = await review({ action: 'anchor', id })
  return r.ok && r.data.anchor_error ? { ok: false, code: r.data.anchor_error } : r
}
export function reviewFile(id: string, approve: boolean, note?: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return demoStaff.reviewFile(id, approve)
  return review(note ? { action: 'decide', id, approve, note } : { action: 'decide', id, approve })
}
