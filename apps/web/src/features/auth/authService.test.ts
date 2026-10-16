import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { signInWithPassword, toCode } from './authService'

vi.mock('../../lib/supabase', () => ({ supabase: { auth: { setSession: vi.fn() } } }))

const authError = (code: string) => Object.assign(new AuthError('x', 400), { code })

describe('toCode', () => {
  it('maps Supabase auth error codes to catalogue codes', () => {
    expect(toCode(authError('invalid_credentials'))).toBe('invalid_credentials')
    expect(toCode(authError('otp_expired'))).toBe('otp_invalid')
    expect(toCode(authError('over_email_send_rate_limit'))).toBe('rate_limited')
    expect(toCode(authError('user_already_exists'))).toBe('email_already_registered')
    expect(toCode(authError('weak_password'))).toBe('weak_password')
  })
  it('maps fetch failures to network_error', () => {
    expect(toCode(new TypeError('Failed to fetch'))).toBe('network_error')
  })
  it('passes unknown codes through so the fallback message can show them', () => {
    expect(toCode(authError('something_new'))).toBe('something_new')
    expect(toCode('nope')).toBe('unknown')
  })
})

describe('signInWithPassword', () => {
  afterEach(() => vi.unstubAllGlobals())
  const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))

  it('posts to the API login proxy and stores the returned session', async () => {
    const fetchMock = reply(200, { access_token: 'at', refresh_token: 'rt' })
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(supabase.auth.setSession).mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null } as never)
    expect(await signInWithPassword('a@b.co', 'pw', 'tok')).toEqual({ ok: true, data: { userId: 'u1' } })
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/api\/login$/)
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body as string)).toEqual({ email: 'a@b.co', password: 'pw', turnstile: 'tok' })
    expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'at', refresh_token: 'rt' })
  })
  it('returns the API error code (429 → rate_limited)', async () => {
    vi.stubGlobal('fetch', reply(429, { error: 'rate_limited' }))
    expect(await signInWithPassword('a@b.co', 'pw')).toEqual({ ok: false, code: 'rate_limited' })
  })
  it('maps an unreachable API to network_error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await signInWithPassword('a@b.co', 'pw')).toEqual({ ok: false, code: 'network_error' })
  })
})
