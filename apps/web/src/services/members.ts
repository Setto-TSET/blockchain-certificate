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

export function manageMember(input: { institution_id: string; user_id: string; action: 'approve' | 'set_role' | 'remove' | 'verify'; member_role?: GrantableRole }): Promise<Result<{ user_id: string }>> {
  return callApi('manage-member', input)
}

export type Joined = { institution_id: string; institution_name: string; member_role: MemberRole; already: boolean }
export function acceptInvitation(code: string): Promise<Result<Joined>> {
  return callApi('accept-invitation', { code })
}
