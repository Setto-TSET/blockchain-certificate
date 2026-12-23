import { describe, expect, it } from 'vitest'
import {
  BATCH_MAX_BYTES, BATCH_MAX_ROWS, checkBatchFile, cleanField, decodeBatch, duplicates, normaliseDate, parseBatch, parseCsv,
  resultCsv, rowErrors, sampleCsv, toIssueInput, validateRows, type BatchRow,
} from './batchCsv'

let n = 0
const seq = () => `id-${++n}`
const HEAD = 'recipient_name,student_email,activity_name,description,category,expires_at'
const row = (over: Partial<BatchRow> = {}): BatchRow => ({
  id: 'r1', row: 1, recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', description: '', category: 'activity', expires_at: '', ...over,
})
const TODAY = '2026-11-28'

describe('parseCsv', () => {
  it('reads quoted fields, doubled quotes, commas and newlines inside quotes', () => {
    expect(parseCsv('a,"b,c","say ""hi""","line1\nline2"\n')).toEqual([['a', 'b,c', 'say "hi"', 'line1\nline2']])
  })
  it('handles CRLF, lone CR, a BOM, blank lines and a missing final newline', () => {
    expect(parseCsv('\uFEFFh1,h2\r\n\r\n1,2\r3,4\n\n5,6')).toEqual([['h1', 'h2'], ['1', '2'], ['3', '4'], ['5', '6']])
  })
  it('keeps empty cells and Thai text intact', () => {
    expect(parseCsv('ชื่อ,,อีเมล\n"สมชาย ดีมาก",,\n')).toEqual([['ชื่อ', '', 'อีเมล'], ['สมชาย ดีมาก', '', '']])
  })
})

describe('parseBatch', () => {
  it('maps the English header in any order, trims cells, lower-cases emails and gives each row its own id', () => {
    const r = parseBatch('activity_name,student_email,recipient_name\n ค่ายวิทย์ , S@X.TH ,สมหญิง ใจดี\nค่ายวิทย์,b@x.th,สมชาย\n', seq)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.rows).toHaveLength(2)
    expect(r.rows[0]).toMatchObject({ row: 1, recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'activity', expires_at: '', description: '' })
    expect(r.rows[0]!.id).not.toBe(r.rows[1]!.id)
  })

  it('accepts Thai header aliases (with "(ไม่บังคับ)" marks) and Thai category labels', () => {
    const csv = '\uFEFFชื่อ-นามสกุลผู้รับ,อีเมลผู้รับ,ชื่อกิจกรรม/หลักสูตร,รายละเอียด (ไม่บังคับ),ประเภท,วันหมดอายุ\r\nสมหญิง,s@x.th,อบรม AI,"ผ่าน, ดีมาก",การอบรม,31/12/2570\r\n'
    const r = parseBatch(csv, seq)
    expect(r.ok && r.rows[0]).toMatchObject({ recipient_name: 'สมหญิง', description: 'ผ่าน, ดีมาก', category: 'training', expires_at: '2027-12-31' })
  })

  it('ignores extra columns and wholly blank rows', () => {
    const r = parseBatch(`${HEAD},note\nก,a@x.th,ค่าย,,,,x\n,,,,,,\n`, seq)
    expect(r.ok && r.rows).toHaveLength(1)
  })

  it('reports file-level problems: empty, header only, missing columns, more than 50 rows', () => {
    expect(parseBatch('', seq)).toEqual({ ok: false, code: 'batch_empty' })
    expect(parseBatch(`${HEAD}\n`, seq)).toEqual({ ok: false, code: 'batch_empty' })
    expect(parseBatch('name,email\nก,a@x.th\n', seq)).toEqual({ ok: false, code: 'batch_missing_columns' })
    const many = Array.from({ length: BATCH_MAX_ROWS + 1 }, (_, i) => `คน ${i},p${i}@x.th,ค่าย,,,`).join('\n')
    expect(parseBatch(`${HEAD}\n${many}`, seq)).toEqual({ ok: false, code: 'batch_too_many_rows' })
    const fifty = Array.from({ length: BATCH_MAX_ROWS }, (_, i) => `คน ${i},p${i}@x.th,ค่าย,,,`).join('\n')
    expect(parseBatch(`${HEAD}\n${fifty}`, seq).ok).toBe(true)
  })

  it('keeps unknown category / bad date text as typed so the review step can flag it', () => {
    const r = parseBatch(`${HEAD}\nก,a@x.th,ค่าย,,กีฬา,31/02/2027\n`, seq)
    expect(r.ok && r.rows[0]).toMatchObject({ category: 'กีฬา', expires_at: '31/02/2027' })
  })

  it('reads the sample file it offers for download', () => {
    const r = parseBatch(sampleCsv(), seq)
    expect(r.ok && r.rows.map((x) => x.category)).toEqual(['activity', 'award'])
    expect(r.ok && validateRows(r.rows, TODAY).size).toBe(0)
    expect(sampleCsv().startsWith('\uFEFF')).toBe(true)
  })

  it("undoes the export's formula guard on a leading = + - @", () => {
    const r = parseBatch(`${HEAD}\n"'-สมชาย",a@x.th,"'=ค่าย",,,\n`, seq)
    expect(r.ok && r.rows[0]).toMatchObject({ recipient_name: '-สมชาย', activity_name: '=ค่าย' })
  })
})

describe('file checks', () => {
  it('needs a .csv up to 1 MB, not empty', () => {
    expect(checkBatchFile({ name: 'a.CSV', size: 10 })).toBe(true)
    expect(checkBatchFile({ name: 'a.xlsx', size: 10 })).toBe('batch_file_type')
    expect(checkBatchFile({ name: 'a.csv', size: BATCH_MAX_BYTES + 1 })).toBe('batch_file_too_large')
    expect(checkBatchFile({ name: 'a.csv', size: 0 })).toBe('batch_empty')
  })
  it('decodes UTF-8 (with BOM) and refuses Thai ANSI (Windows-874) bytes', () => {
    const utf8 = new TextEncoder().encode('\uFEFFชื่อ').buffer
    expect(decodeBatch(utf8 as ArrayBuffer)).toBe('ชื่อ') // TextDecoder drops the BOM
    expect(decodeBatch(new Uint8Array([0xaa, 0xd7, 0xe8, 0xcd]).buffer)).toBeNull() // "ชื่อ" in TIS-620
  })
})

describe('normaliseDate / cleanField', () => {
  it('accepts ISO and D/M/YYYY (Buddhist year converted), rejects impossible dates', () => {
    expect(normaliseDate('2027-1-5')).toBe('2027-01-05')
    expect(normaliseDate('5/1/2027')).toBe('2027-01-05')
    expect(normaliseDate('31.12.2570')).toBe('2027-12-31')
    expect(normaliseDate('2027-02-30')).toBeNull()
    expect(normaliseDate('tomorrow')).toBeNull()
  })
  it('cleans edits the same way as the file', () => {
    expect(cleanField('student_email', ' A@X.TH ')).toBe('a@x.th')
    expect(cleanField('category', 'รางวัล')).toBe('award')
    expect(cleanField('category', '')).toBe('activity')
    expect(cleanField('expires_at', '1/2/2028')).toBe('2028-02-01')
    expect(cleanField('expires_at', '  ')).toBe('')
    expect(cleanField('recipient_name', ' ก ')).toBe(' ก ') // names keep spaces while typing; trimmed when sent
  })
})

describe('rowErrors / duplicates', () => {
  it('passes a complete row', () => {
    expect(rowErrors(row(), TODAY)).toEqual({})
  })
  it('flags required fields, email, lengths, category and dates (same rules as the single form + API limits)', () => {
    expect(rowErrors(row({ recipient_name: ' ', student_email: 'nope', activity_name: '' }), TODAY)).toEqual({
      recipient_name: 'recipient_name_required', student_email: 'invalid_email', activity_name: 'activity_name_required',
    })
    expect(rowErrors(row({ recipient_name: 'ก'.repeat(121), activity_name: 'ข'.repeat(121), description: 'ค'.repeat(1001) }), TODAY)).toEqual({
      recipient_name: 'batch_too_long', activity_name: 'batch_too_long', description: 'batch_too_long',
    })
    expect(rowErrors(row({ category: 'กีฬา' }), TODAY)).toEqual({ category: 'batch_invalid_category' })
    expect(rowErrors(row({ expires_at: '31/02/2027' }), TODAY)).toEqual({ expires_at: 'batch_invalid_date' })
    expect(rowErrors(row({ expires_at: '2026-11-27' }), TODAY)).toEqual({ expires_at: 'batch_date_past' })
    expect(rowErrors(row({ expires_at: TODAY }), TODAY)).toEqual({})
  })
  it('flags later rows with the same email + activity (case and spacing ignored), pointing at the first', () => {
    const rows = [row({ id: 'a', row: 1 }), row({ id: 'b', row: 2, student_email: 'S@X.th', activity_name: ' ค่ายวิทย์ ' }), row({ id: 'c', row: 3, activity_name: 'อื่น' })]
    expect([...duplicates(rows)]).toEqual([['b', 1]])
    const v = validateRows(rows, TODAY)
    expect(v.get('b')).toEqual({ row: 'batch_duplicate' })
    expect(v.has('a')).toBe(false)
    expect(v.has('c')).toBe(false)
  })
})

describe('toIssueInput', () => {
  it('sends no template fields with an uploaded file', () => {
    const body = toIssueInput(row(), 'i1', null)
    for (const k of ['template', 'signer_name', 'signer_title', 'custom']) expect(body).not.toHaveProperty(k)
  })
  it('builds the issue-certificate body with the row id as idempotency key', () => {
    const body = toIssueInput(row({ id: '11111111-1111-4111-8111-111111111111', recipient_name: ' ก ', expires_at: '2027-12-31', category: 'award', description: ' ' }), 'i1', { template: 'modern', signer_name: ' ดร.ก ', signer_title: '' })
    expect(body).toEqual({
      institution_id: 'i1', recipient_name: 'ก', activity_name: 'ค่ายวิทย์', description: undefined, student_email: 's@x.th', category: 'award',
      expires_at: '2027-12-31T23:59:59+07:00', idempotency_key: '11111111-1111-4111-8111-111111111111', template: 'modern', signer_name: 'ดร.ก', signer_title: undefined,
    })
  })
  it('adds the institution design only when given (D-073)', () => {
    const custom = { background_url: 'https://x/bg.png', name_x: 0.5, name_y: 0.45, name_size: 36, name_color: '#16283f' }
    const t = { template: 'classic' as const, signer_name: '', signer_title: '' }
    expect(toIssueInput(row(), 'i1', t, custom).custom).toEqual(custom)
    expect(toIssueInput(row(), 'i1', t)).not.toHaveProperty('custom')
    expect(toIssueInput(row(), 'i1', t, null)).not.toHaveProperty('custom')
  })
  it('drops the signer title without a signer name', () => {
    expect(toIssueInput(row(), 'i1', { template: 'classic', signer_name: '', signer_title: 'อธิการบดี' })).toMatchObject({ signer_name: undefined, signer_title: undefined })
  })
})

describe('resultCsv', () => {
  it('round-trips through the parser: BOM, header, one line per row, Thai and commas intact', () => {
    const rows = [row({ id: 'a', row: 1, recipient_name: 'สมหญิง, ใจดี' }), row({ id: 'b', row: 2, student_email: 'b@x.th' }), row({ id: 'c', row: 3, student_email: 'c@x.th' })]
    const csv = resultCsv(rows, { a: { status: 'success', certId: 'c-1' }, b: { status: 'failed', code: 'issue_failed' } })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(parseCsv(csv)).toEqual([
      ['row', 'recipient_name', 'student_email', 'activity_name', 'status', 'certificate_id', 'error'],
      ['1', 'สมหญิง, ใจดี', 's@x.th', 'ค่ายวิทย์', 'success', 'c-1', ''],
      ['2', 'สมหญิง ใจดี', 'b@x.th', 'ค่ายวิทย์', 'failed', '', 'issue_failed'],
      ['3', 'สมหญิง ใจดี', 'c@x.th', 'ค่ายวิทย์', 'waiting', '', ''],
    ])
  })
  it('can be read back as a batch file (to re-run the failed rows)', () => {
    const csv = resultCsv([row({ id: 'a' })], { a: { status: 'failed', code: 'issue_failed' } })
    const r = parseBatch(csv, seq)
    expect(r.ok && r.rows[0]).toMatchObject({ recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์' })
  })
})
