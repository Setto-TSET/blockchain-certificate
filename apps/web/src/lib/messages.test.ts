import { describe, expect, it } from 'vitest'
import { MESSAGES, msgOf } from './messages'

describe('msgOf', () => {
  it('returns the catalogue entry for a known code', () => {
    expect(msgOf('otp_invalid').title).toBe('รหัสยืนยันไม่ถูกต้อง')
  })
  it('falls back to a generic message that shows the code', () => {
    const m = msgOf('weird_code')
    expect(m.title).toBe('เกิดข้อผิดพลาด')
    expect(m.detail).toContain('weird_code')
  })
  it('handles missing code', () => {
    expect(msgOf(undefined).detail).toContain('unknown')
  })
  it('never uses banned words (GLOSSARY.md)', () => {
    const banned = ['เกียรติบัตร', 'OTP', 'hash', 'token', 'JWT', '2FA']
    for (const m of Object.values(MESSAGES)) {
      const text = `${m.title} ${m.detail} ${m.action ?? ''}`
      for (const word of banned) expect(text).not.toContain(word)
    }
  })
})
