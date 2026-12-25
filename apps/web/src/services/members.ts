import { DEMO, demoFixtures } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import { callApi } from './api'

export type MemberRole = Database['public']['Enums']['member_role']
export type MemberStatus = Database['public']['Enums']['member_status']
export type GrantableRole = Exclude<MemberRole, 'owner'>
export type Member = { user_id: string; name: string; email: string; member_role: MemberRole; status: MemberStatus; joined_at: string | null; verified_at?: string | null; verified_by_label?: string | null }
export type Invitation = { id: string; code: string; member_role: MemberRole; email: string | null; max_uses: number | null; used_count: number; expires_at: string | null; created_at: string | null }

/** Institution admins read members and their profiles through RLS (0001 "inst admin read", "inst admin read members"). */
export async function listMembers(instId: string): Promise<Member[]> {
  if (DEMO) {
    return demoFixtures.people().filter((p) => p.membership).map((p) => ({
      user_id: p.profile.id, name: `${p.profile.first_name} ${p.profile.last_name}`, email: p.profile.email,
      member_role: p.membership!.member_role as MemberRole, status: 'active' as const, joined_at: p.joined_at,
    }))
  }
  const { data, error } = await supabase
    .from('institution_members')
    .select('user_id, member_role, status, joined_at, profiles!institution_members_user_id_fkey(first_name, last_name, email, verified_at, verified_by_label)')
    .eq('institution_id', instId)
    .neq('status', 'removed')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((m) => ({
    user_id: m.user_id,
    name: [m.profiles?.first_name, m.profiles?.last_name].filter(Boolean).join(' ') || (m.profiles?.email ?? ''),
    email: m.profiles?.email ?? '',
    member_role: m.member_role,
    status: m.status,
    joined_at: m.joined_at,
    verified_at: m.profiles?.verified_at ?? null,
    verified_by_label: m.profiles?.verified_by_label ?? null,
  }))
}

export async function listInvitations(instId: string): Promise<Invitation[]> {
  if (DEMO) return []
  const { data, error } = await supabase
    .from('invitations')
    .select('id, code, member_role, email, max_uses, used_count, expires_at, created_at')
    .eq('institution_id', instId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return data.map((i) => ({ ...i, used_count: i.used_count ?? 0 }))
}

export type CreatedInvitation = { code: string; link: string; expires_at: string; member_role: GrantableRole }
export function createInvitation(input: { institution_id: string; member_role: GrantableRole; max_uses: number; expires_in_hours: number; email?: string }): Promise<Result<CreatedInvitation>> {
  return callApi('create-invitation', input.email ? input : { ...input, email: undefined })
}

export type MemberAction = 'approve' | 'reject' | 'set_role' | 'remove' | 'verify'
export function manageMember(input: { institution_id: string; user_id: string; action: MemberAction; member_role?: GrantableRole }): Promise<Result<{ user_id: string }>> {
  return callApi('manage-member', input)
}

export type Joined = { institution_id: string; institution_name: string; member_role: MemberRole; already: boolean }
export function acceptInvitation(code: string): Promise<Result<Joined>> {
  return callApi('accept-invitation', { code })
}

/** A pending ask to join (D-051), with what the institution needs to decide: photo, name, verification. */
export type JoinRequest = {
  user_id: string; name: string; email: string; avatar_url: string | null; university: string | null
  verified_at: string | null; verified_by_label: string | null; requested_at: string | null
}
/** RLS: institution admins read only their own institution's rows and those people's profiles (0001, 0023). */
export async function listJoinRequests(instId: string): Promise<JoinRequest[]> {
  if (DEMO) return []
  const { data, error } = await supabase
    .from('institution_members')
    .select('user_id, created_at, profiles!institution_members_user_id_fkey(first_name, last_name, email, avatar_url, university, verified_at, verified_by_label)')
    .eq('institution_id', instId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((m) => ({
    user_id: m.user_id,
    name: [m.profiles?.first_name, m.profiles?.last_name].filter(Boolean).join(' ') || (m.profiles?.email ?? ''),
    email: m.profiles?.email ?? '',
    avatar_url: m.profiles?.avatar_url ?? null,
    university: m.profiles?.university ?? null,
    verified_at: m.profiles?.verified_at ?? null,
    verified_by_label: m.profiles?.verified_by_label ?? null,
    requested_at: m.created_at,
  }))
}

/** The signed-in user's own requests that wait for an institution. No name: the institution was suspended since, so RLS hides it. */
export type MyRequest = { institution_id: string; name: string | null }
export async function listMyRequests(userId: string): Promise<MyRequest[]> {
  if (DEMO) return []
  const { data, error } = await supabase.from('institution_members').select('institution_id, institutions(name)').eq('user_id', userId).eq('status', 'pending')
  if (error) throw error
  return data.map((m) => ({ institution_id: m.institution_id, name: m.institutions?.name ?? null }))
}

export function requestJoin(institution_id: string, action: 'request' | 'cancel'): Promise<Result<{ institution_id: string; status: MemberStatus }>> {
  return callApi('request-join', { institution_id, action })
}

/** Certificates this institution issued to its members, grouped by recipient (RLS "inst admin read all", 0001). */
export type MemberCertificate = { id: string; activity_name: string; status: Database['public']['Enums']['cert_status']; ipfs_cid: string | null; issued_at: string | null }
export async function listMemberCertificates(instId: string): Promise<Record<string, MemberCertificate[]>> {
  if (DEMO) return {}
  const { data, error } = await supabase
    .from('certificates')
    .select('id, student_id, activity_name, status, ipfs_cid, issued_at')
    .eq('institution_id', instId)
    .not('student_id', 'is', null)
    .order('issued_at', { ascending: false })
    .limit(1000)
  if (error) throw error
  const by: Record<string, MemberCertificate[]> = {}
  for (const { student_id, ...c } of data) if (student_id) (by[student_id] ??= []).push(c)
  return by
}

/** Active people of the institution with name + email, for issuers choosing recipients (D-059, RPC 0027). */
export type Recipient = { user_id: string; name: string; email: string; avatar_url: string | null; member_role: MemberRole; verified: boolean }
export async function listRecipients(instId: string): Promise<Recipient[]> {
  if (DEMO) {
    return demoFixtures.people().filter((p) => p.membership).map((p) => ({
      user_id: p.profile.id, name: `${p.profile.first_name} ${p.profile.last_name}`.trim(), email: p.profile.email,
      avatar_url: null, member_role: p.membership!.member_role as MemberRole, verified: false,
    }))
  }
  const { data, error } = await supabase.rpc('institution_recipients', { inst: instId })
  if (error) throw error
  return data.map((r) => ({ ...r, avatar_url: r.avatar_url ?? null }))
}
