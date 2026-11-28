import { z } from 'zod'
import { CONSENT_VERSION } from '../../../lib/consent'
import type { SignUpMeta } from '../authService'

/**
 * Two sign-up forms as in the thesis book (บทที่ 2 รูปที่ 7–10, D-042):
 * - student: ชื่อ-นามสกุล, มหาวิทยาลัย (ไม่บังคับ), อีเมล, รหัสผ่าน, ยืนยันรหัสผ่าน
 * - institution: ชื่อสถาบัน, อีเมล, ที่อยู่, รหัสผ่าน, ยืนยันรหัสผ่าน — the account owner becomes the institution's
 *   admin; the institution itself waits for staff verification (registerInstitution after the email is confirmed).
 */
export type RegisterKind = 'student' | 'institution'

export type RegisterData = {
  kind: RegisterKind
  full_name: string
  university: string
  institution_name: string
  address: string
  email: string
  password: string
  confirm: string
  consent: boolean
}

export const emptyRegister = (kind: RegisterKind): RegisterData => ({
  kind, full_name: '', university: '', institution_name: '', address: '', email: '', password: '', confirm: '', consent: false,
})

/** "ธนกร ศรีวัฒน์" → first + last; everything after the first space is the last name. */
export function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/)
  return { first: parts[0] ?? '', last: parts.slice(1).join(' ') }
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

export function validateRegister(d: RegisterData): true | string {
  if (d.kind === 'student') {
    const { first, last } = splitName(d.full_name)
    if (!first || !last) return 'name_required'
  } else {
    if (!d.institution_name.trim()) return 'institution_name_required'
    if (!d.address.trim()) return 'address_required'
  }
  if (!z.email().safeParse(d.email.trim()).success) return 'invalid_email'
  if (!isPasswordAcceptable(d.password)) return 'weak_password'
  if (d.password !== d.confirm) return 'password_mismatch'
  if (!d.consent) return 'consent_required'
  return true
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function toSignUpMeta(d: RegisterData): SignUpMeta {
  if (d.kind === 'institution') {
    // The profile of an institution account is named after the institution (it signs the institution's work).
    const name = d.institution_name.trim()
    return { role: 'educator', first_name: name, last_name: '', university: name, position: 'ผู้ดูแลสถาบัน', consent_version: CONSENT_VERSION }
  }
  const { first, last } = splitName(d.full_name)
  return { role: 'learner', first_name: first, last_name: last, university: d.university.trim() || undefined, consent_version: CONSENT_VERSION }
}
