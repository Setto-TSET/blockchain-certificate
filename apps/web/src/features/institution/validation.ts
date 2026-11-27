// Message codes live in lib/messages.ts. Pure checks so wizards and tests share them.
import { looksLikeEmail } from '../../lib/email'

export function validEmail(v: string): boolean {
  return looksLikeEmail(v.trim())
}

/** Facebook page link: https only, facebook.com or fb.com (book fig 17). */
export function validFacebook(v: string): boolean {
  if (!v.trim()) return true
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' && /(^|\.)(facebook\.com|fb\.com)$/.test(u.hostname)
  } catch {
    return false
  }
}

export function validWebsite(v: string): boolean {
  if (!v.trim()) return true
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export type InstitutionForm = { name: string; address: string; contact_email: string; website: string }
export const EMPTY_INSTITUTION: InstitutionForm = { name: '', address: '', contact_email: '', website: '' }

export function checkInstitution(d: InstitutionForm): true | string {
  if (!d.name.trim()) return 'institution_name_required'
  if (!d.address.trim()) return 'address_required'
  if (!validEmail(d.contact_email)) return 'invalid_email'
  if (!validWebsite(d.website)) return 'invalid_website'
  return true
}

export type IssueForm = {
  activity_name: string; category: 'activity' | 'academic' | 'training' | 'skill' | 'award' | 'other'; description: string; expires_at: string
  recipient_name: string; student_email: string; idempotency_key: string
}

export function checkIssueDetails(d: IssueForm): true | string {
  if (!d.activity_name.trim()) return 'activity_name_required'
  return true
}

export function checkRecipient(d: IssueForm): true | string {
  if (!d.recipient_name.trim()) return 'recipient_name_required'
  if (!validEmail(d.student_email)) return 'invalid_email'
  return true
}

/** <input type="date"> gives YYYY-MM-DD; the API wants an ISO datetime. End of that day, Bangkok time. */
export function expiresIso(date: string): string | undefined {
  return date ? `${date}T23:59:59+07:00` : undefined
}
