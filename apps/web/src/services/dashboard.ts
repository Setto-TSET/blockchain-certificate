import { DEMO, demo, demoFixtures } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import { ISSUED_STATUSES } from '../lib/labels'
import { CHECKED_ROLES, ONLINE_WINDOW_MS } from '../lib/memberStatus'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { InstStatus } from './institutions'
import { readAll } from './readAll'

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
  approved_at: string | null
  /** An issuer is given their own, a plain member only what they received (0001 RLS): never the institution's for them. */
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
      name: inst.name, status: inst.status, approved_at: inst.approved_at,
      certs: countBy(certs, 'status', ZERO_CERTS),
      recent: certs.slice(0, 5).map((c) => ({ id: c.id, activity_name: c.activity_name, recipient_name: c.recipient_name, status: c.status, issued_at: c.issued_at, created_at: c.created_at })),
      members: {
        active: members.length, pending: 0,
        recent: members.map((m) => ({ user_id: m.profile.id, name: `${m.profile.first_name} ${m.profile.last_name}`, member_role: m.membership!.member_role as MemberRole, joined_at: m.joined_at })),
      },
    }
  }
  const [inst, certs, recent, members] = await Promise.all([
    supabase.from('institutions').select('name, status, approved_at').eq('id', instId).maybeSingle(),
    readAll((from, to) => supabase.from('certificates').select('status', { count: 'exact' }).eq('institution_id', instId).order('created_at').order('id').range(from, to)),
    supabase.from('certificates').select('id, activity_name, metadata, student_email, status, issued_at, created_at')
      .eq('institution_id', instId).order('created_at', { ascending: false }).limit(5),
    supabase.from('institution_members').select('user_id, member_role, status, joined_at, profiles!institution_members_user_id_fkey(first_name, last_name, email)')
      .eq('institution_id', instId).order('joined_at', { ascending: false, nullsFirst: false }).limit(500),
  ])
  for (const r of [inst, recent, members]) if (r.error) throw r.error
  if (!inst.data) throw new Error('institution not visible')
  const m = members.data ?? []
  return {
    name: inst.data.name,
    status: inst.data.status,
    approved_at: inst.data.approved_at,
    certs: countBy(certs, 'status', ZERO_CERTS),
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
/** `members`: learners and educators. `issued`: every certificate issued, also those revoked later. */
export type StaffNumbers = { members: number; online: number; institutions: number; issued: number }
const ROLES: UserRole[] = ['learner', 'educator', 'institution_admin', 'platform_admin', 'super_admin']

/** YYYY-MM in local time, the calendar the people who read it live by. */
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** The last `n` calendar months as YYYY-MM keys, oldest first. */
export function lastMonths(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => monthOf(new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1)))
}

export function monthBars(rows: { status: CertStatus; issued_at: string | null; revoked_at: string | null }[], months: string[]): MonthBar[] {
  const bars = new Map(months.map((m) => [m, { month: m, issued: 0, revoked: 0 }]))
  for (const r of rows) {
    if (r.issued_at && ISSUED_STATUSES.includes(r.status)) { const b = bars.get(monthOf(new Date(r.issued_at))); if (b) b.issued += 1 }
    if (r.revoked_at) { const b = bars.get(monthOf(new Date(r.revoked_at))); if (b) b.revoked += 1 }
  }
  return [...bars.values()]
}

type Counted = PromiseLike<{ count: number | null; error: unknown }>
/** The total of a query with `head: true`. No total is an error, not a zero. */
export async function total(q: Counted): Promise<number> {
  const { count, error } = await q
  if (error) throw error
  if (count === null) throw new Error('count missing')
  return count
}
const accounts = () => supabase.from('profiles').select('id', { count: 'exact', head: true }).is('deleted_at', null)

export async function getStaffNumbers(now = new Date()): Promise<StaffNumbers> {
  if (DEMO) {
    const people = demoStaff.people()
    return {
      members: people.filter((u) => u.role === 'learner' || u.role === 'educator').length,
      online: people.filter((u) => u.last_seen_at !== null && now.getTime() - new Date(u.last_seen_at).getTime() < ONLINE_WINDOW_MS).length,
      institutions: (await demo.adminInstitutions('approved')).length, issued: demoFixtures.issued().filter((c) => ISSUED_STATUSES.includes(c.status)).length,
    }
  }
  const [members, online, institutions, issued] = await Promise.all([
    total(accounts().in('role', CHECKED_ROLES)),
    total(accounts().gte('last_seen_at', new Date(now.getTime() - ONLINE_WINDOW_MS).toISOString())),
    total(supabase.from('institutions').select('id', { count: 'exact', head: true }).eq('status', 'approved').eq('is_platform', false)), // not the platform's own issuer (0021)
    total(supabase.from('certificates').select('id', { count: 'exact', head: true }).in('status', ISSUED_STATUSES)),
  ])
  return { members, online, institutions, issued }
}

export async function getRoleCounts(): Promise<{ role: UserRole; count: number }[]> {
  if (DEMO) return ROLES.map((role) => ({ role, count: demoStaff.people().filter((u) => u.role === role).length }))
  return Promise.all(ROLES.map(async (role) => ({ role, count: await total(accounts().eq('role', role)) })))
}

/** Certificates issued and revoked in each of the last 12 months. */
export async function getMonthBars(now = new Date()): Promise<MonthBar[]> {
  const months = lastMonths(12, now)
  if (DEMO) return monthBars(demoFixtures.issued().map((c) => ({ status: c.status, issued_at: c.issued_at, revoked_at: c.revoked_at ?? null })), months)
  const since = new Date(`${months[0]}-01T00:00:00`).toISOString() // no Z: the local start of the month
  return monthBars(await readAll((from, to) => supabase.from('certificates').select('issued_at, revoked_at, status', { count: 'exact' })
    .or(`issued_at.gte.${since},revoked_at.gte.${since}`).order('created_at').order('id').range(from, to)), months)
}
