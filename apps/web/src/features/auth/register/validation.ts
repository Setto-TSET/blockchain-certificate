import { z } from 'zod'
import { CONSENT_VERSION } from '../../../lib/consent'
import type { SignUpMeta } from '../authService'

export type RegisterData = {
  /** 'institution' is UI-only: the staff member opening an institution account signs up as an educator, then registers the institution. */
  role: '' | 'learner' | 'educator' | 'institution'
  first_name: string
  last_name: string
  education_level: '' | 'secondary' | 'higher' | 'other'
  university: string
  position: string
  email: string
  password: string
  consent: boolean
}

export const EMPTY_REGISTER: RegisterData = {
  role: '', first_name: '', last_name: '', education_level: '', university: '', position: '', email: '', password: '', consent: false,
}

export function validateRole(d: RegisterData): true | string {
  return d.role ? true : 'register_role_required'
}

export function validatePersonal(d: RegisterData): true | string {
  if (!d.first_name.trim() || !d.last_name.trim()) return 'name_required'
  if (d.role === 'learner' && !d.education_level) return 'education_level_required'
  if (d.role !== 'learner' && !d.position.trim()) return 'position_required'
  return true
}

/** Mirrors Supabase `minimum_password_length = 8` + `letters_digits`. */
export function isPasswordAcceptable(pw: string): boolean {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw)
}

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (!isPasswordAcceptable(pw)) return 0
  const long = pw.length >= 12 ? 1 : 0
  const mixed = /[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw) ? 1 : 0
  return (1 + long + mixed) as 1 | 2 | 3
}

export function validateAccount(d: RegisterData): true | string {
  if (!z.email().safeParse(d.email.trim()).success) return 'invalid_email'
  if (!isPasswordAcceptable(d.password)) return 'weak_password'
  if (!d.consent) return 'consent_required'
  return true
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function toSignUpMeta(d: RegisterData): SignUpMeta {
  const learner = d.role === 'learner'
  return {
    role: learner ? 'learner' : 'educator',
    first_name: d.first_name.trim(),
    last_name: d.last_name.trim(),
    education_level: learner && d.education_level ? d.education_level : undefined,
    university: d.university.trim() || undefined,
    position: learner ? undefined : d.position.trim() || undefined,
    consent_version: CONSENT_VERSION,
  }
}
