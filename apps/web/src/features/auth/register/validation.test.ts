import { describe, expect, it } from 'vitest'
import { EMPTY_REGISTER, isPasswordAcceptable, passwordStrength, toSignUpMeta, validateAccount, validatePersonal, validateRole, type RegisterData } from './validation'

const d = (over: Partial<RegisterData>): RegisterData => ({ ...EMPTY_REGISTER, ...over })

describe('register validation', () => {
  it('needs a role', () => {
    expect(validateRole(d({}))).toBe('register_role_required')
    expect(validateRole(d({ role: 'learner' }))).toBe(true)
  })
  it('needs names, and level for learners or position for educators', () => {
    expect(validatePersonal(d({ role: 'learner' }))).toBe('name_required')
    expect(validatePersonal(d({ role: 'learner', first_name: 'ก', last_name: 'ข' }))).toBe('education_level_required')
    expect(validatePersonal(d({ role: 'educator', first_name: 'ก', last_name: 'ข' }))).toBe('position_required')
    expect(validatePersonal(d({ role: 'educator', first_name: 'ก', last_name: 'ข', position: 'ครู' }))).toBe(true)
    // institution sign-up is a staff member: needs a position, no education level
    expect(validatePersonal(d({ role: 'institution', first_name: 'ก', last_name: 'ข' }))).toBe('position_required')
    expect(validatePersonal(d({ role: 'institution', first_name: 'ก', last_name: 'ข', position: 'เจ้าหน้าที่ทะเบียน' }))).toBe(true)
  })
  it('checks email, password rule and consent in that order', () => {
    expect(validateAccount(d({ email: 'nope' }))).toBe('invalid_email')
    expect(validateAccount(d({ email: 'a@b.co', password: 'short1' }))).toBe('weak_password')
    expect(validateAccount(d({ email: 'a@b.co', password: 'longenough1' }))).toBe('consent_required')
    expect(validateAccount(d({ email: 'a@b.co', password: 'longenough1', consent: true }))).toBe(true)
  })
  it('scores passwords', () => {
    expect(isPasswordAcceptable('abcdefgh')).toBe(false)
    expect(passwordStrength('abcdefg1')).toBe(1)
    expect(passwordStrength('abcdefghijk1')).toBe(2)
    expect(passwordStrength('Abcdefghijk1!')).toBe(3)
  })
  it('builds signup metadata per role', () => {
    const learner = toSignUpMeta(d({ role: 'learner', first_name: ' ก ', last_name: 'ข', education_level: 'higher', university: '', position: 'x' }))
    expect(learner).toEqual({ role: 'learner', first_name: 'ก', last_name: 'ข', education_level: 'higher', university: undefined, position: undefined, consent_version: 'v1' })
    const educator = toSignUpMeta(d({ role: 'educator', first_name: 'ก', last_name: 'ข', position: 'ครู', education_level: 'higher' }))
    expect(educator.education_level).toBeUndefined()
    expect(educator.position).toBe('ครู')
    // institution is UI-only: stored as an educator account (the staff member), then registers the institution
    const inst = toSignUpMeta(d({ role: 'institution', first_name: 'ก', last_name: 'ข', position: 'เจ้าหน้าที่ทะเบียน' }))
    expect(inst.role).toBe('educator')
    expect(inst.position).toBe('เจ้าหน้าที่ทะเบียน')
  })
})
