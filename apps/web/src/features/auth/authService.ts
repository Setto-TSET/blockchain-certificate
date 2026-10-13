import { isAuthError, isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Membership, Profile, Result } from './session'

const CODE_MAP: Record<string, string> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  otp_expired: 'otp_invalid',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  user_already_exists: 'email_already_registered',
  email_exists: 'email_already_registered',
  weak_password: 'weak_password',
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
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session))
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

export async function signInWithPassword(email: string, password: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export async function sendLoginOtp(email: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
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
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: meta } })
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
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  return error ? fail(error) : { ok: true, data: undefined }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
