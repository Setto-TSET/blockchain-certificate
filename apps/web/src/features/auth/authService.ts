import { isAuthError, isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { takeCaptcha } from '../../lib/captcha'
import { DEMO, setDemoRole } from '../../lib/demo'
import { markDataChanged } from '../../lib/freshness'
import { supabase } from '../../lib/supabase'
import { isTestAccount, type Membership, type Profile, type Result } from './session'

const CODE_MAP: Record<string, string> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  otp_expired: 'otp_invalid',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  user_already_exists: 'email_already_registered',
  email_exists: 'email_already_registered',
  weak_password: 'weak_password',
  same_password: 'same_password',
  validation_failed: 'invalid_email',
}

export function toCode(error: unknown): string {
  if (isAuthRetryableFetchError(error) || error instanceof TypeError) return 'network_error'
  if (isAuthError(error) && error.code) return CODE_MAP[error.code] ?? error.code
  return 'unknown'
}

const fail = (error: unknown): { ok: false; code: string } => ({ ok: false, code: toCode(error) })

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onSessionChange(cb: (session: Session | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    // Sign-in, sign-out and the emailed code change what the database lets this person see (RLS, 0028).
    if (event !== 'INITIAL_SESSION' && event !== 'TOKEN_REFRESHED') markDataChanged()
    cb(session)
  })
  return () => data.subscription.unsubscribe()
}

export async function fetchAuthBundle(userId: string): Promise<{ profile: Profile | null; memberships: Membership[] }> {
  const [profile, members] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('institution_members').select('institution_id, member_role, institutions(name)').eq('user_id', userId).eq('status', 'active'),
  ])
  if (profile.error) throw profile.error
  if (members.error) throw members.error
  return {
    profile: profile.data,
    memberships: members.data.map((m) => ({
      institution_id: m.institution_id,
      member_role: m.member_role,
      institution_name: m.institutions?.name ?? '',
    })),
  }
}

/** Goes through POST /api/login so failed attempts are counted on the server (D-024). */
export async function signInWithPassword(email: string, password: string): Promise<Result<{ userId: string }>> {
  const turnstile = await takeCaptcha()
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, ...(turnstile ? { turnstile } : {}) }),
    })
  } catch {
    return { ok: false, code: 'network_error' }
  }
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string }
  if (!res.ok || !body.access_token || !body.refresh_token) return { ok: false, code: body.error ?? 'unknown' }
  const { data, error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

/** Swaps the password session for one the API minted with an emailed-code method, without sending mail. */
async function testOtpSession(): Promise<Result> {
  const session = await getSession()
  if (!session) return { ok: false, code: 'unauthorized' }
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/test-otp`, {
      method: 'POST',
      headers: { authorization: `Bearer ${session.access_token}` },
    })
  } catch {
    return { ok: false, code: 'network_error' }
  }
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string }
  if (!res.ok || !body.access_token || !body.refresh_token) return { ok: false, code: body.error ?? 'unknown' }
  const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token })
  return error ? fail(error) : { ok: true, data: undefined }
}

export async function sendLoginOtp(email: string): Promise<Result> {
  if (isTestAccount(email)) return testOtpSession()
  const captchaToken = await takeCaptcha()
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, captchaToken } })
  return error ? fail(error) : { ok: true, data: undefined }
}

export async function verifyLoginOtp(email: string, token: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export type SignUpMeta = {
  role: 'learner' | 'educator'
  first_name: string
  last_name: string
  education_level?: 'secondary' | 'higher' | 'other'
  university?: string
  position?: string
  consent_version: string
}
export type SignUpInput = { email: string; password: string; meta: SignUpMeta }

export async function signUp({ email, password, meta }: SignUpInput): Promise<Result> {
  const captchaToken = await takeCaptcha()
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: meta, captchaToken } })
  if (error) return fail(error)
  // With email confirmation on, Supabase hides existing accounts by returning a user with no identities.
  if (data.user && data.user.identities?.length === 0) return { ok: false, code: 'email_already_registered' }
  return { ok: true, data: undefined }
}

export async function verifySignupOtp(email: string, token: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export async function resendSignupOtp(email: string): Promise<Result> {
  const captchaToken = await takeCaptcha()
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { captchaToken } })
  return error ? fail(error) : { ok: true, data: undefined }
}

// ===== Forgot password (D-038): emailed 6-digit recovery code → new password =====

/** Always reports success for a well-formed email, so the form never reveals whether an account exists. */
export async function sendPasswordResetCode(email: string): Promise<Result> {
  if (DEMO) return { ok: false, code: 'demo_unavailable' }
  const captchaToken = await takeCaptcha()
  const { error } = await supabase.auth.resetPasswordForEmail(email, { captchaToken })
  if (error && toCode(error) !== 'user_not_found') return fail(error)
  return { ok: true, data: undefined }
}

export async function verifyRecoveryOtp(email: string, token: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

/** Sets the new password on the recovery session, then signs out everywhere so the user signs in again (2FA applies). */
export async function setNewPassword(password: string): Promise<Result> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return fail(error)
  await supabase.auth.signOut({ scope: 'global' })
  return { ok: true, data: undefined }
}

export async function signOut(): Promise<void> {
  if (DEMO) return setDemoRole(null)
  await supabase.auth.signOut()
}

/** /me/settings "ออกจากระบบทุกอุปกรณ์": revokes every refresh token of this account, not just this browser's (§10.2). */
export async function signOutEverywhere(): Promise<Result> {
  if (DEMO) {
    setDemoRole(null)
    return { ok: true, data: undefined }
  }
  const { error } = await supabase.auth.signOut({ scope: 'global' })
  return error ? fail(error) : { ok: true, data: undefined }
}
