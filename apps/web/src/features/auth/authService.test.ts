import { describe, expect, it } from 'vitest'
import { AuthError } from '@supabase/supabase-js'
import { toCode } from './authService'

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
