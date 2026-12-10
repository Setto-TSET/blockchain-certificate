import type { Session } from '@supabase/supabase-js'
import type { Database } from '../../types/database'

export type Profile = Database['public']['Tables']['profiles']['Row']
export type UserRole = Database['public']['Enums']['user_role']
export type MemberRole = Database['public']['Enums']['member_role']
export type Membership = { institution_id: string; member_role: MemberRole; institution_name: string }
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; code: string }

/** Authentication methods recorded in the access token (`amr` claim). UX only — the API re-checks server-side. */
export function sessionAmr(session: Session | null): string[] {
  if (!session) return []
  try {
    const part = session.access_token.split('.')[1] ?? ''
    const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: { method?: string }[] }
    return (claims.amr ?? []).flatMap((a) => (a.method ? [a.method] : []))
  } catch {
    return []
  }
}

// Methods that prove the user read a code from their inbox. Verified against local Supabase in Task 10 Step 6.
const OTP_METHODS = new Set(['otp', 'email/signup', 'magiclink'])

/** Seconds since the latest emailed-code proof in this session, or null if there is none. Server limit: 300 s (D-021). */
export function otpAgeSec(session: Session | null, nowMs = Date.now()): number | null {
  if (!session) return null
  try {
    const part = session.access_token.split('.')[1] ?? ''
    const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: { method?: string; timestamp?: number }[] }
    const ts = (claims.amr ?? []).filter((a) => a.method && OTP_METHODS.has(a.method) && typeof a.timestamp === 'number').map((a) => a.timestamp as number)
    return ts.length ? Math.floor(nowMs / 1000) - Math.max(...ts) : null
  } catch {
    return null
  }
}

export function isOtpSession(session: Session | null): boolean {
  return sessionAmr(session).some((m) => OTP_METHODS.has(m))
}

const STRICT_ROLES: UserRole[] = ['institution_admin', 'platform_admin', 'super_admin']

/** §10.1: the second step is mandatory for admins and anyone who can issue; optional for others. */
export function needsOtp(profile: Profile, memberships: Membership[]): boolean {
  return profile.two_factor_enabled || twoFactorForced(profile, memberships)
}

/** The part of §10.1 the user cannot switch off (/me/settings shows it locked; the API refuses it too). */
export function twoFactorForced(profile: Pick<Profile, 'role'>, memberships: Membership[]): boolean {
  return STRICT_ROLES.includes(profile.role) || memberships.some((m) => m.member_role !== 'member')
}

/** Seed test accounts (@certchain.test) skip the emailed code when VITE_TEST_OTP_BYPASS is on; the API must allow it too (TEST_OTP_BYPASS). */
export function isTestAccount(email: string): boolean {
  return import.meta.env.VITE_TEST_OTP_BYPASS === 'true' && email.trim().toLowerCase().endsWith('@certchain.test')
}

export function isStaff(role: UserRole): boolean {
  return role === 'platform_admin' || role === 'super_admin'
}

export function homePath(profile: Profile): string {
  // D-062: a person lands on the public home page itself, with the menu in a drawer.
  return isStaff(profile.role) ? '/admin/dashboard' : '/'
}
