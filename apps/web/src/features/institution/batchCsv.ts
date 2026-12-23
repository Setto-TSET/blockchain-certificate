// Pure CSV logic of ออกเกียรติบัตร (PROJECT_PLAN §8.2 batch row): parse, validate, serialise.
// No React, no services — the page and the tests share it. Message codes live in lib/messages.ts.
import { toCsv, type CsvColumn } from '../../lib/csv'
import type { CertCategory, CertTemplate, CustomLayout, IssueInput } from '../../services/certificates'
import { validEmail } from './validation'

export const BATCH_MAX_ROWS = 50
export const BATCH_MAX_BYTES = 1024 * 1024

export const BATCH_FIELDS = ['recipient_name', 'student_email', 'activity_name', 'description', 'category', 'expires_at'] as const
export type BatchField = (typeof BATCH_FIELDS)[number]
const REQUIRED: BatchField[] = ['recipient_name', 'student_email', 'activity_name']

/** Same limits as the API's issueSchema (apps/api/src/lib/issue.ts). */
const MAX_LEN: Record<BatchField, number> = { recipient_name: 120, student_email: 254, activity_name: 120, description: 1000, category: 40, expires_at: 40 }

export const CATEGORY_LABEL: Record<CertCategory, string> = {
  activity: 'กิจกรรม', academic: 'วิชาการ', training: 'การอบรม', skill: 'ทักษะ', award: 'รางวัล', other: 'อื่น ๆ',
}
const CATEGORIES = Object.keys(CATEGORY_LABEL) as CertCategory[]

/** Thai labels on the page = what people type in a sheet. Keys are normalised with `norm()`. */
const HEADER_ALIASES: Record<string, BatchField> = {
  recipient_name: 'recipient_name', name: 'recipient_name', recipient: 'recipient_name',
  'ชื่อ-นามสกุลผู้รับ': 'recipient_name', 'ชื่อ-นามสกุล': 'recipient_name', 'ชื่อนามสกุล': 'recipient_name', 'ชื่อผู้รับ': 'recipient_name', 'ชื่อ': 'recipient_name',
  student_email: 'student_email', email: 'student_email', 'e-mail': 'student_email',
  'อีเมลผู้รับ': 'student_email', 'อีเมล': 'student_email', 'อีเมล์': 'student_email',
  activity_name: 'activity_name', activity: 'activity_name',
  'ชื่อกิจกรรม/หลักสูตร': 'activity_name', 'ชื่อกิจกรรม': 'activity_name', 'กิจกรรม': 'activity_name', 'หลักสูตร': 'activity_name',
  description: 'description', 'รายละเอียด': 'description',
  category: 'category', 'ประเภท': 'category', 'หมวด': 'category',
  expires_at: 'expires_at', expires: 'expires_at', expiry: 'expires_at', 'วันหมดอายุ': 'expires_at',
}
const CATEGORY_ALIASES: Record<string, CertCategory> = {
  ...Object.fromEntries(CATEGORIES.map((c) => [c, c])),
  ...Object.fromEntries(Object.entries(CATEGORY_LABEL).map(([c, l]) => [norm(l), c as CertCategory])),
  'อบรม': 'training', 'อื่นๆ': 'other', 'อื่น': 'other',
}

/** Lower-case, no surrounding/duplicate spaces, no "(ไม่บังคับ)" or "*" marks people copy from the form. */
function norm(s: string): string {
  return s.replace(/\(ไม่บังคับ\)|\*/g, '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/ (?=[/-])|(?<=[/-]) /g, '')
}

export type BatchRow = {
  /** Also the idempotency key: one per row for the whole run, so a retry never issues twice. */
  id: string
  /** 1-based data row number as the user sees it (header not counted). */
  row: number
  recipient_name: string; student_email: string; activity_name: string; description: string
  /** A category code when recognised, otherwise the text as typed (flagged by `rowErrors`). */
  category: string
  /** YYYY-MM-DD when recognised, otherwise the text as typed (flagged). Empty = no expiry. */
  expires_at: string
}
export type RowErrors = Partial<Record<BatchField | 'row', string>>

/**
 * RFC 4180 reader: quoted fields, "" inside quotes, commas/newlines inside quotes, CRLF/LF/CR, a leading BOM.
 * Blank lines are skipped. Returns raw cells (not trimmed).
 */
export function parseCsv(text: string): string[][] {
  const src = text.startsWith('\uFEFF') ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let i = 0
  const endRow = () => {
    row.push(cell)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    cell = ''
  }
  while (i < src.length) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 2; continue }
        quoted = false
      } else cell += ch
      i += 1
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\r' || ch === '\n') {
      endRow()
      if (ch === '\r' && src[i + 1] === '\n') i += 1
    } else cell += ch
    i += 1
  }
  if (cell !== '' || row.length > 0) endRow()
  return rows
}

/** Undo lib/csv.ts's formula guard ('=…) so a file the system exported reads back as typed. */
function unescapeCell(v: string): string {
  return /^'[=+\-@]/.test(v) ? v.slice(1) : v
}

/** Accepts YYYY-MM-DD, or D/M/YYYY as Excel shows it (a Buddhist year ≥ 2400 is converted). Returns YYYY-MM-DD or null. */
export function normaliseDate(raw: string): string | null {
  const v = raw.trim()
  let y: number, m: number, d: number
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v)
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v)
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])]
  else return null
  if (y >= 2400) y -= 543
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function normaliseCategory(raw: string): string {
  const v = raw.trim()
  if (!v) return 'activity'
  return CATEGORY_ALIASES[norm(v)] ?? v
}

/** Clean one edited or parsed value the same way (so inline edits and the file follow one rule). */
export function cleanField(field: BatchField, raw: string): string {
  if (field === 'category') return normaliseCategory(raw)
  if (field === 'expires_at') return raw.trim() ? normaliseDate(raw) ?? raw.trim() : ''
  if (field === 'student_email') return raw.trim().toLowerCase()
  return raw
}

export type ParseResult = { ok: true; rows: BatchRow[] } | { ok: false; code: string }

/** Header row (English column names or Thai aliases, any order, extra columns ignored) + up to 50 data rows. */
export function parseBatch(text: string, newId: () => string = () => crypto.randomUUID()): ParseResult {
  const table = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ''))
  const header = table[0]
  if (!header) return { ok: false, code: 'batch_empty' }
  const colOf = new Map<BatchField, number>()
  header.forEach((h, i) => {
    const f = HEADER_ALIASES[norm(h)]
    if (f && !colOf.has(f)) colOf.set(f, i)
  })
  if (REQUIRED.some((f) => !colOf.has(f))) return { ok: false, code: 'batch_missing_columns' }
  const body = table.slice(1)
  if (body.length === 0) return { ok: false, code: 'batch_empty' }
  if (body.length > BATCH_MAX_ROWS) return { ok: false, code: 'batch_too_many_rows' }
  const rows = body.map((cells, i): BatchRow => {
    const get = (f: BatchField) => {
      const c = colOf.get(f)
      const raw = c === undefined ? '' : unescapeCell(cells[c] ?? '')
      return cleanField(f, raw.trim())
    }
    return {
      id: newId(), row: i + 1,
      recipient_name: get('recipient_name'), student_email: get('student_email'), activity_name: get('activity_name'),
      description: get('description'), category: get('category'), expires_at: get('expires_at'),
    }
  })
  return { ok: true, rows }
}

/** File checks before reading: .csv only, ≤ 1 MB. */
export function checkBatchFile(f: { name: string; size: number }): true | string {
  if (!/\.csv$/i.test(f.name)) return 'batch_file_type'
  if (f.size > BATCH_MAX_BYTES) return 'batch_file_too_large'
  if (f.size === 0) return 'batch_empty'
  return true
}

/** Decode bytes as UTF-8 (BOM or not). A sheet saved as Thai ANSI (TIS-620/Windows-874) is not valid UTF-8 → null. */
export function decodeBatch(bytes: ArrayBuffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** Local calendar date (the date input and the user's idea of "today"). */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Same rules as the single-issue form (validation.ts) plus the API's lengths, category list and an expiry not in the past. */
export function rowErrors(r: BatchRow, today: string = todayIso()): RowErrors {
  const e: RowErrors = {}
  if (!r.recipient_name.trim()) e.recipient_name = 'recipient_name_required'
  else if (r.recipient_name.trim().length > MAX_LEN.recipient_name) e.recipient_name = 'batch_too_long'
  if (!validEmail(r.student_email) || r.student_email.trim().length > MAX_LEN.student_email) e.student_email = 'invalid_email'
  if (!r.activity_name.trim()) e.activity_name = 'activity_name_required'
  else if (r.activity_name.trim().length > MAX_LEN.activity_name) e.activity_name = 'batch_too_long'
  if (r.description.trim().length > MAX_LEN.description) e.description = 'batch_too_long'
  if (!CATEGORIES.includes(r.category as CertCategory)) e.category = 'batch_invalid_category'
  if (r.expires_at) {
    const d = normaliseDate(r.expires_at)
    if (!d) e.expires_at = 'batch_invalid_date'
    else if (d < today) e.expires_at = 'batch_date_past'
  }
  return e
}

const dupKey = (r: BatchRow) => `${r.student_email.trim().toLowerCase()}\u0000${r.activity_name.trim().toLowerCase().replace(/\s+/g, ' ')}`

/** Same email + same activity again = the person would get the certificate twice. Maps each later row's id → the first row number. */
export function duplicates(rows: BatchRow[]): Map<string, number> {
  const first = new Map<string, number>()
  const dup = new Map<string, number>()
  for (const r of rows) {
    if (!r.student_email.trim() || !r.activity_name.trim()) continue
    const k = dupKey(r)
    const seen = first.get(k)
    if (seen === undefined) first.set(k, r.row)
    else dup.set(r.id, seen)
  }
  return dup
}

/** Every row's problems, keyed by row id; rows without problems are left out. Duplicates go under `row`. */
export function validateRows(rows: BatchRow[], today: string = todayIso()): Map<string, RowErrors> {
  const dup = duplicates(rows)
  const out = new Map<string, RowErrors>()
  for (const r of rows) {
    const e = rowErrors(r, today)
    if (dup.has(r.id)) e.row = 'batch_duplicate'
    if (Object.keys(e).length > 0) out.set(r.id, e)
  }
  return out
}

export type TemplateFields = { template: CertTemplate; signer_name: string; signer_title: string }

/** The issue-certificate body for one row. `t` is null when the institution uploads its own file. */
export function toIssueInput(r: BatchRow, institutionId: string, t: TemplateFields | null, custom?: CustomLayout | null): IssueInput {
  const signer = t?.signer_name.trim()
  return {
    institution_id: institutionId,
    recipient_name: r.recipient_name.trim(),
    activity_name: r.activity_name.trim(),
    description: r.description.trim() || undefined,
    student_email: r.student_email.trim().toLowerCase(),
    category: r.category as CertCategory,
    expires_at: r.expires_at ? `${r.expires_at}T23:59:59+07:00` : undefined,
    idempotency_key: r.id,
    ...(t ? { template: t.template, signer_name: signer || undefined, signer_title: signer ? t.signer_title.trim() || undefined : undefined } : {}),
    ...(custom ? { custom } : {}),
  }
}

/** The file people download in step ①: English column names (what the parser expects first) + two filled examples. */
export function sampleCsv(): string {
  type S = Record<BatchField, string>
  const ex: S[] = [
    { recipient_name: 'สมหญิง ใจดี', student_email: 'somying@example.com', activity_name: 'ค่ายวิทยาศาสตร์ 2569', description: 'เข้าร่วมครบ 3 วัน', category: 'activity', expires_at: '' },
    { recipient_name: 'สมชาย รักเรียน', student_email: 'somchai@example.com', activity_name: 'ค่ายวิทยาศาสตร์ 2569', description: '', category: 'award', expires_at: '2027-12-31' },
  ]
  return toCsv(ex, BATCH_FIELDS.map((f): CsvColumn<S> => ({ header: f, value: (r) => r[f] })))
}

export type RowStatus = 'waiting' | 'running' | 'success' | 'pending' | 'failed' | 'unknown'
export type RowOutcome = { status: RowStatus; code?: string; certId?: string }

/** Result file (step ⑥): one line per row; status is a fixed English code so the file sorts/filters the same in any language. */
export function resultCsv(rows: BatchRow[], outcomes: Record<string, RowOutcome | undefined>): string {
  return toCsv(rows, [
    { header: 'row', value: (r) => r.row },
    { header: 'recipient_name', value: (r) => r.recipient_name },
    { header: 'student_email', value: (r) => r.student_email },
    { header: 'activity_name', value: (r) => r.activity_name },
    { header: 'status', value: (r) => outcomes[r.id]?.status ?? 'waiting' },
    { header: 'certificate_id', value: (r) => outcomes[r.id]?.certId ?? '' },
    { header: 'error', value: (r) => outcomes[r.id]?.code ?? '' },
  ])
}
