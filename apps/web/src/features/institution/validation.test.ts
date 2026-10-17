import { describe, expect, it } from 'vitest'
import { checkInstitution, checkRecipient, EMPTY_INSTITUTION, expiresIso, validWebsite, type IssueForm } from './validation'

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

describe('issue form', () => {
  const d = { recipient_name: 'สมหญิง', student_email: 'b@x.th' } as IssueForm
  it('recipient needs a name and email', () => {
    expect(checkRecipient(d)).toBe(true)
    expect(checkRecipient({ ...d, recipient_name: '' })).toBe('recipient_name_required')
    expect(checkRecipient({ ...d, student_email: 'nope' })).toBe('invalid_email')
  })
  it('expiry date becomes end of day Bangkok time', () => {
    expect(expiresIso('2027-03-31')).toBe('2027-03-31T23:59:59+07:00')
    expect(expiresIso('')).toBeUndefined()
  })
})
