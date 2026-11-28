import { describe, expect, it } from 'vitest'
import { emptyRegister, isPasswordAcceptable, passwordStrength, splitName, toSignUpMeta, validateRegister, type RegisterData } from './validation'

const ok = { email: 'a@b.co', password: 'longenough1', confirm: 'longenough1', consent: true }
const s = (over: Partial<RegisterData>): RegisterData => ({ ...emptyRegister('student'), ...over })
const i = (over: Partial<RegisterData>): RegisterData => ({ ...emptyRegister('institution'), ...over })

describe('register validation (book figs 7, 9)', () => {
  it('splits a full name at the first space', () => {
    expect(splitName('  ธนกร   ศรี วัฒน์ ')).toEqual({ first: 'ธนกร', last: 'ศรี วัฒน์' })
    expect(splitName('ธนกร')).toEqual({ first: 'ธนกร', last: '' })
  })
  it('student needs first and last name', () => {
    expect(validateRegister(s({ ...ok, full_name: 'ธนกร' }))).toBe('name_required')
    expect(validateRegister(s({ ...ok, full_name: 'ธนกร ศรีวัฒน์' }))).toBe(true)
  })
  it('institution needs a name and an address', () => {
    expect(validateRegister(i({ ...ok }))).toBe('institution_name_required')
    expect(validateRegister(i({ ...ok, institution_name: 'ม.ทดสอบ' }))).toBe('address_required')
    expect(validateRegister(i({ ...ok, institution_name: 'ม.ทดสอบ', address: 'กรุงเทพฯ' }))).toBe(true)
  })
  it('checks email, password rule, confirmation and consent in that order', () => {
    const base = { full_name: 'ก ข' }
    expect(validateRegister(s({ ...base, email: 'nope' }))).toBe('invalid_email')
    expect(validateRegister(s({ ...base, email: 'a@b.co', password: 'short1' }))).toBe('weak_password')
    expect(validateRegister(s({ ...base, email: 'a@b.co', password: 'longenough1', confirm: 'other' }))).toBe('password_mismatch')
    expect(validateRegister(s({ ...base, ...ok, consent: false }))).toBe('consent_required')
  })
  it('scores passwords', () => {
    expect(isPasswordAcceptable('abcdefgh')).toBe(false)
    expect(passwordStrength('abcdefg1')).toBe(1)
    expect(passwordStrength('abcdefghijk1')).toBe(2)
    expect(passwordStrength('Abcdefghijk1!')).toBe(3)
  })
  it('builds signup metadata per form', () => {
    expect(toSignUpMeta(s({ full_name: ' ก  ข ', university: '' }))).toEqual({ role: 'learner', first_name: 'ก', last_name: 'ข', university: undefined, consent_version: 'v2' })
    const inst = toSignUpMeta(i({ institution_name: ' ม.ทดสอบ ' }))
    expect(inst).toMatchObject({ role: 'educator', first_name: 'ม.ทดสอบ', university: 'ม.ทดสอบ' })
  })
})
