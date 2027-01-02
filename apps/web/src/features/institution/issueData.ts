// Data and checks of the ออกเกียรติบัตร steps. No React, so the steps and the tests share it.
import type { CustomLayout } from '../../services/certificates'
import type { Recipient } from '../../services/members'
import { BATCH_MAX_ROWS, rowErrors, type BatchRow, type RowErrors } from './batchCsv'
import type { TemplateChoice } from './templateChoice'

/** Ready-made template, the institution's own background (D-073), or a finished file (D-042). */
export type Design = 'template' | 'custom' | 'file'
export type Activity = { activity_name: string; category: string; description: string; expires_at: string }
export type Extra = { id: string; recipient_name: string; student_email: string }
export type IssueData = {
  activity: Activity; design: Design; tpl: TemplateChoice; custom: CustomLayout | null; file: File | null
  picked: Recipient[]; extra: Extra[]
  /** Typed into "เพิ่มผู้รับ" but not added yet. */
  draft?: { name: string; email: string }
  /** The CSV file that was refused: why, and which of its people must be corrected. Nobody from it is on the list. */
  csv?: { code: string; bad: { row: number; who: string; code: string }[] }
  /** Idempotency key per email address, fixed when the person is first added. */
  keys: Record<string, string>
}

export const DRAFT_NAME_ID = 'recipient-draft-name'
export const DRAFT_EMAIL_ID = 'recipient-draft-email'
/** The field that still has text in it. */
export const focusDraft = (d: IssueData) => document.getElementById(d.draft?.name.trim() ? DRAFT_NAME_ID : DRAFT_EMAIL_ID)?.focus()

export const emailKey = (e: string) => e.trim().toLowerCase()
export const emailsOf = (d: IssueData) => [...d.picked.map((p) => emailKey(p.email)), ...d.extra.map((x) => emailKey(x.student_email))]
export const peopleCount = (d: IssueData) => d.picked.length + d.extra.length
/** The API takes an uploaded file for one person only. */
export const maxRecipients = (d: IssueData) => (d.design === 'file' ? 1 : BATCH_MAX_ROWS)

/** Activity fields checked with the same rules as a CSV row (a stand-in recipient fills the recipient fields). */
export function activityErrors(a: Activity): RowErrors {
  const { recipient_name: _n, student_email: _e, ...rest } = rowErrors({ id: '', row: 0, recipient_name: 'x', student_email: 'x@x.co', ...a })
  return rest
}

export function checkActivity(d: IssueData): true | string {
  if (Object.keys(activityErrors(d.activity)).length > 0) return 'batch_activity_invalid'
  if (d.design === 'custom' && !d.custom) return 'batch_background_missing'
  if (d.design === 'file' && !d.file) return 'certificate_file_required'
  return true
}

export function checkRecipients(d: IssueData): true | string {
  if (d.draft?.name.trim() || d.draft?.email.trim()) return 'recipient_not_added'
  if (d.csv) return 'csv_not_added'
  const n = peopleCount(d)
  if (n === 0) return 'batch_no_recipients'
  // The name is printed for good and shown publicly, so an email never stands in for it.
  if (d.picked.some((p) => !p.name.trim())) return 'recipient_name_required'
  if (n > maxRecipients(d)) return d.design === 'file' ? 'file_one_recipient' : 'batch_too_many_rows'
  return new Set(emailsOf(d)).size === n ? true : 'batch_duplicate'
}

/** One BatchRow per person; the id is that person's idempotency key, fixed when they were picked. */
export function rowsOf(d: IssueData): BatchRow[] {
  const people = [
    ...d.picked.map((p) => ({ name: p.name, email: p.email })),
    ...d.extra.map((x) => ({ name: x.recipient_name, email: x.student_email })),
  ]
  return people.map((p, i) => ({
    id: d.keys[emailKey(p.email)] ?? emailKey(p.email), row: i + 1,
    recipient_name: p.name, student_email: p.email, ...d.activity,
  }))
}

/** Keys for newly added people (kept for people already picked, so a re-pick never issues twice). */
export function withKeys(keys: Record<string, string>, emails: string[]): Record<string, string> {
  const next = { ...keys }
  for (const e of emails) next[emailKey(e)] ??= crypto.randomUUID()
  return next
}
