import { describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { homePath, isOtpSession, isStaff, isTestAccount, needsOtp, otpAgeSec, sessionAmr, twoFactorForced, type Membership, type Profile } from './session'

function fakeSession(amr: { method: string }[]): Session {
  const payload = btoa(JSON.stringify({ sub: 'u1', amr })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return { access_token: `x.${payload}.y` } as Session
}

const profile = (over: Partial<Profile> = {}): Profile => ({ role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile
const member = (member_role: Membership['member_role']): Membership => ({ institution_id: 'i1', member_role, institution_name: 'สถาบัน' })

describe('session rules', () => {
  it('reads amr methods from the access token', () => {
    expect(sessionAmr(fakeSession([{ method: 'password' }]))).toEqual(['password'])
  })
  it('returns [] for a malformed token or no session', () => {
    expect(sessionAmr({ access_token: 'garbage' } as Session)).toEqual([])
    expect(sessionAmr(null)).toEqual([])
  })
  it('treats otp sessions as verified, password sessions as not', () => {
    expect(isOtpSession(fakeSession([{ method: 'otp' }]))).toBe(true)
    expect(isOtpSession(fakeSession([{ method: 'password' }]))).toBe(false)
  })
  it('requires the second step for admin roles, issuers, and opted-in users', () => {
    expect(needsOtp(profile(), [])).toBe(false)
    expect(needsOtp(profile(), [member('member')])).toBe(false)
    expect(needsOtp(profile({ two_factor_enabled: true }), [])).toBe(true)
    expect(needsOtp(profile({ role: 'educator' }), [member('issuer')])).toBe(true)
    expect(needsOtp(profile({ role: 'institution_admin' }), [])).toBe(true)
    expect(needsOtp(profile({ role: 'platform_admin' }), [])).toBe(true)
  })
  it('twoFactorForced ignores the opt-in flag (what /me/settings cannot switch off)', () => {
    expect(twoFactorForced(profile({ two_factor_enabled: true }), [])).toBe(false)
    expect(twoFactorForced(profile(), [member('owner')])).toBe(true)
    expect(twoFactorForced(profile({ role: 'super_admin' }), [])).toBe(true)
  })
  it('routes staff to /admin and everyone else to /me', () => {
    expect(isStaff('super_admin')).toBe(true)
    expect(isStaff('institution_admin')).toBe(false)
    expect(homePath(profile({ role: 'platform_admin' }))).toBe('/admin/dashboard')
    expect(homePath(profile({ role: 'educator' }))).toBe('/me/dashboard')
  })
})

describe('otpAgeSec', () => {
  const tok = (amr: unknown) => ({ access_token: `x.${btoa(JSON.stringify({ amr }))}.y` }) as Session
  it('ages from the newest code proof, ignores password', () => {
    const now = 1_000_000_000_000
    const s = tok([{ method: 'password', timestamp: 999_999_990 }, { method: 'otp', timestamp: 999_999_700 }, { method: 'otp', timestamp: 999_999_900 }])
    expect(otpAgeSec(s, now)).toBe(100)
  })
  it('null without a code proof or session', () => {
    expect(otpAgeSec(tok([{ method: 'password', timestamp: 1 }]))).toBeNull()
    expect(otpAgeSec(null)).toBeNull()
  })
})

describe('isTestAccount', () => {
  it('needs VITE_TEST_OTP_BYPASS and the exact test domain', () => {
    expect(isTestAccount('platform1@certchain.test')).toBe(false)
    vi.stubEnv('VITE_TEST_OTP_BYPASS', 'true')
    expect(isTestAccount(' Platform1@CertChain.test ')).toBe(true)
    expect(isTestAccount('x@certchain.test.evil.com')).toBe(false)
    expect(isTestAccount('boss@gmail.com')).toBe(false)
    vi.unstubAllEnvs()
  })
})
