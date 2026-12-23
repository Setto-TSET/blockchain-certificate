import { describe, expect, it } from 'vitest'
import { checkInstitution, EMPTY_INSTITUTION, validWebsite } from './validation'

describe('institution form', () => {
  const ok = { ...EMPTY_INSTITUTION, name: 'สถาบัน', address: 'กรุงเทพฯ', contact_email: 'a@x.th' }
  it('requires name, address and a valid email', () => {
    expect(checkInstitution(ok)).toBe(true)
    expect(checkInstitution({ ...ok, name: ' ' })).toBe('institution_name_required')
    expect(checkInstitution({ ...ok, address: '' })).toBe('address_required')
    expect(checkInstitution({ ...ok, contact_email: 'x' })).toBe('invalid_email')
  })
  it('website: empty or http(s) only', () => {
    expect(validWebsite('')).toBe(true)
    expect(validWebsite('https://ex.ac.th')).toBe(true)
    expect(validWebsite('javascript:alert(1)')).toBe(false)
    expect(checkInstitution({ ...ok, website: 'ftp://x' })).toBe('invalid_website')
  })
})
