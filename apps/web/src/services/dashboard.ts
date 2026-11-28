import { DEMO, demoFixtures } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { InstStatus } from './institutions'

type CertStatus = Database['public']['Enums']['cert_status']
type UserRole = Database['public']['Enums']['user_role']
type MemberRole = Database['public']['Enums']['member_role']

export type CertCounts = Record<CertStatus, number>
const ZERO_CERTS: CertCounts = { pending: 0, verified: 0, revoked: 0, failed: 0, unclaimed: 0 }

function countBy<K extends string>(rows: { [k: string]: unknown }[], key: string, zero: Record<K, number>): Record<K, number> {
  const out = { ...zero }
  for (const r of rows) {
    const k = r[key] as K
    if (k in out) out[k] += 1
  }
  return out
}

// ===== /institution/:id/dashboard (PROJECT_PLAN §8) — read through RLS as the caller =====

export type RecentCert = { id: string; activity_name: string; recipient_name: string | null; status: CertStatus; issued_at: string | null; created_at: string | null }
export type RecentMember = { user_id: string; name: string; member_role: MemberRole; joined_at: string | null }
export type InstitutionDashboard = {
  name: string
  status: InstStatus
  certs: CertCounts
  recent: RecentCert[]
  /** Admins see every member; issuers and members only themselves (0001 RLS), so the card is admin-only. */
  members: { active: number; pending: number; recent: RecentMember[] }
}

export async function getInstitutionDashboard(instId: string): Promise<InstitutionDashboard> {
  if (DEMO) {
    const inst = demoFixtures.institution()
    const certs = demoFixtures.issued()
    const members = demoFixtures.people().filter((p) => p.membership)
    return {
      name: inst.name, status: inst.status,
      certs: countBy(certs, 'status', ZERO_CERTS),
      recent: certs.slice(0, 5).map((c) => ({ id: c.id, activity_name: c.activity_name, recipient_name: c.recipient_name, status: c.status, issued_at: c.issued_at, created_at: c.created_at })),
      members: {
        active: members.length, pending: 0,
        recent: members.map((m) => ({ user_id: m.profile.id, name: `${m.profile.first_name} ${m.profile.last_name}`, member_role: m.membership!.member_role as MemberRole, joined_at: m.joined_at })),
      },
    }
  }
  const [inst, certs, recent, members] = await Promise.all([
    supabase.from('institutions').select('name, status').eq('id', instId).maybeSingle(),
    supabase.from('certificates').select('status').eq('institution_id', instId).limit(10000),
    supabase.from('certificates').select('id, activity_name, metadata, student_email, status, issued_at, created_at')
      .eq('institution_id', instId).order('created_at', { ascending: false }).limit(5),
    supabase.from('institution_members').select('user_id, member_role, status, joined_at, profiles!institution_members_user_id_fkey(first_name, last_name, email)')
      .eq('institution_id', instId).order('joined_at', { ascending: false, nullsFirst: false }).limit(500),
  ])
  for (const r of [inst, certs, recent, members]) if (r.error) throw r.error
  if (!inst.data) throw new Error('institution not visible')
  const m = members.data ?? []
  return {
    name: inst.data.name,
    status: inst.data.status,
    certs: countBy(certs.data ?? [], 'status', ZERO_CERTS),
    recent: (recent.data ?? []).map(({ metadata, student_email, ...c }) => ({
      ...c,
      recipient_name: (metadata && typeof metadata === 'object' && !Array.isArray(metadata) && typeof metadata.recipient_name === 'string' ? metadata.recipient_name : null) ?? student_email,
    })),
    members: {
      active: m.filter((x) => x.status === 'active').length,
      pending: m.filter((x) => x.status === 'pending').length,
      recent: m.filter((x) => x.status === 'active').slice(0, 5).map((x) => ({
        user_id: x.user_id,
        name: [x.profiles?.first_name, x.profiles?.last_name].filter(Boolean).join(' ') || (x.profiles?.email ?? ''),
        member_role: x.member_role,
        joined_at: x.joined_at,
      })),
    },
  }
}

// ===== /admin/dashboard (PROJECT_PLAN §8) — staff read every table through RLS "staff read" =====

export type MonthBar = { month: string; issued: number; revoked: number }
export type AdminDashboard = {
  users: Record<UserRole, number>
  online: number
  institutions: Record<InstStatus, number>
  certs: CertCounts
  months: MonthBar[]
}
const ZERO_ROLES: Record<UserRole, number> = { learner: 0, educator: 0, institution_admin: 0, platform_admin: 0, super_admin: 0 }
const ZERO_INST: Record<InstStatus, number> = { pending: 0, approved: 0, suspended: 0 }
export const ONLINE_WINDOW_MS = 5 * 60_000

/** The last `n` calendar months as YYYY-MM keys, oldest first. */
export function lastMonths(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

export function monthBars(rows: { issued_at: string | null; revoked_at: string | null }[], months: string[]): MonthBar[] {
  const bars = new Map(months.map((m) => [m, { month: m, issued: 0, revoked: 0 }]))
  for (const r of rows) {
    if (r.issued_at) { const b = bars.get(r.issued_at.slice(0, 7)); if (b) b.issued += 1 }
    if (r.revoked_at) { const b = bars.get(r.revoked_at.slice(0, 7)); if (b) b.revoked += 1 }
  }
  return [...bars.values()]
}

export async function getAdminDashboard(now = new Date()): Promise<AdminDashboard> {
  const months = lastMonths(12, now)
  if (DEMO) {
    const certs = demoFixtures.issued()
    const inst = demoFixtures.institution()
    return {
      users: countBy(demoFixtures.people().map((p) => p.profile), 'role', ZERO_ROLES),
      online: 1,
      institutions: { ...ZERO_INST, [inst.status]: 1 },
      certs: countBy(certs, 'status', ZERO_CERTS),
      months: monthBars(certs.map((c) => ({ issued_at: c.issued_at, revoked_at: c.status === 'revoked' ? c.issued_at : null })), months),
    }
  }
  const since = `${months[0]}-01T00:00:00Z`
  const onlineSince = new Date(now.getTime() - ONLINE_WINDOW_MS).toISOString()
  const [users, online, insts, certs, dated] = await Promise.all([
    supabase.from('profiles').select('role').is('deleted_at', null).limit(20000),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('last_seen_at', onlineSince),
    supabase.from('institutions').select('status').limit(10000),
    supabase.from('certificates').select('status').limit(50000),
    supabase.from('certificates').select('issued_at, revoked_at').or(`issued_at.gte.${since},revoked_at.gte.${since}`).limit(50000),
  ])
  for (const r of [users, online, insts, certs, dated]) if (r.error) throw r.error
  return {
    users: countBy(users.data ?? [], 'role', ZERO_ROLES),
    online: online.count ?? 0,
    institutions: countBy(insts.data ?? [], 'status', ZERO_INST),
    certs: countBy(certs.data ?? [], 'status', ZERO_CERTS),
    months: monthBars(dated.data ?? [], months),
  }
}
