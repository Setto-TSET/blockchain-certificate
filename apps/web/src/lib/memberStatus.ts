import type { Database } from '../types/database'
import { thaiDate } from './format'

/** Where an account stands with staff (GLOSSARY §7). */
export type MemberStatus = 'suspended' | 'verified' | 'rejected' | 'pending'
export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = { verified: 'ผ่านการยืนยัน', pending: 'รอการยืนยัน', rejected: 'ไม่อนุมัติ', suspended: 'ถูกระงับ' }

/** The roles staff confirm. */
export const CHECKED_ROLES = ['learner', 'educator'] as const satisfies readonly Database['public']['Enums']['user_role'][]

/** The first that fits; `listUsers` filters by the same rules. Null: a role staff do not check, and nobody confirmed the account. */
export function memberStatus(u: { is_active: boolean; role: string; verified_at?: string | null; verification_rejected_at?: string | null }): MemberStatus | null {
  if (!u.is_active) return 'suspended'
  if (u.verified_at) return 'verified'
  if (!(CHECKED_ROLES as readonly string[]).includes(u.role)) return null
  return u.verification_rejected_at ? 'rejected' : 'pending'
}

export const ONLINE_WINDOW_MS = 5 * 60_000
const ago = new Intl.RelativeTimeFormat('th', { numeric: 'auto' })
/** When an account was last used: exact enough to act on, a date once it is more than a week ago. */
export function lastSeen(iso: string | null, now = Date.now()): string {
  if (!iso) return 'ยังไม่เคยใช้งาน'
  const ms = now - new Date(iso).getTime()
  if (ms < ONLINE_WINDOW_MS) return 'ออนไลน์'
  if (ms < 3_600_000) return ago.format(-Math.floor(ms / 60_000), 'minute')
  if (ms < 86_400_000) return ago.format(-Math.floor(ms / 3_600_000), 'hour')
  return ms < 7 * 86_400_000 ? ago.format(-Math.floor(ms / 86_400_000), 'day') : thaiDate(iso)
}
