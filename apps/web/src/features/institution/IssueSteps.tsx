// The three steps of ออกเกียรติบัตร: activity and design, recipients, review.
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { DocMarkBadge } from '../../components/CertThumb'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { downloadCsvText } from '../../lib/csv'
import { thaiDate } from '../../lib/format'
import { MEMBER_ROLE_LABEL } from '../../lib/labels'
import { msgOf } from '../../lib/messages'
import { listAllIssued, previewCertificate, type CertCategory, type CertStatus, type CertTemplate } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { uploadImage } from '../../services/images'
import { useAuth } from '../auth/useAuth'
import { listRecipients, type Recipient } from '../../services/members'
import { activityKey } from './albums'
import { CATEGORY_LABEL, checkBatchFile, decodeBatch, parseBatch, rowErrors, sampleCsv, type RowErrors } from './batchCsv'
import { CustomTemplateField } from './CustomTemplateField'
import {
  activityErrors, DRAFT_EMAIL_ID, DRAFT_NAME_ID, emailKey, emailsOf, maxRecipients, peopleCount, rowsOf, withKeys,
  type Activity, type Design, type IssueData,
} from './issueData'
import { TemplatePicker } from './TemplatePicker'
import { validEmail } from './validation'

/** GLOSSARY §7 (D-050), same names as the TemplatePicker cards. */
const TEMPLATE_TITLE: Record<CertTemplate, string> = { classic: 'ทางการ', modern: 'ทันสมัย', minimal: 'มินิมอล', award: 'รางวัล' }
const fieldClass = 'min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base'
const DESIGNS: [Design, string][] = [['template', 'แม่แบบสำเร็จรูป'], ['custom', 'แบบเกียรติบัตรของสถาบัน'], ['file', 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว']]
/** Buttons that vanish or switch off when pressed hand their focus to this line. */
const COUNT_ID = 'recipient-count'
const focusCount = () => document.getElementById(COUNT_ID)?.focus()

/** A certificate in one of these states is one the person already has (or is about to). */
const HELD: CertStatus[] = ['verified', 'unclaimed', 'pending']
/** Focused after people are removed at the review. */
const AMOUNT_ID = 'review-amount'

/* ① กิจกรรมและแบบ */

export function ActivityStep({ instId, data, setData }: { instId: string; data: IssueData; setData: (p: Partial<IssueData>) => void }) {
  const errors = activityErrors(data.activity)
  const set = (p: Partial<Activity>) => setData({ activity: { ...data.activity, ...p } })
  const [touched, setTouched] = useState(false)
  const show = (k: keyof RowErrors) => (touched ? errors[k] : undefined) ?? null
  const listId = useId()
  // Suggestions only: the step works without them.
  const issued = useQuery({ queryKey: ['issued', instId], queryFn: () => listAllIssued(instId) })
  const earlier = [...new Set((issued.data ?? []).map((c) => activityKey(c.activity_name)))]
  return (
    <div className="flex flex-col gap-4" onBlur={() => setTouched(true)}>
      <TextField label="ชื่อกิจกรรม" list={listId} hint="เลือกกิจกรรมเดิม หรือพิมพ์ชื่อใหม่" value={data.activity.activity_name} maxLength={120} errorCode={show('activity_name')}
        onChange={(e) => set({ activity_name: e.target.value })} />
      <datalist id={listId}>{earlier.map((a) => <option key={a} value={a} />)}</datalist>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CategorySelect value={data.activity.category} error={show('category') ?? undefined} onChange={(category) => set({ category })} />
        <TextField label="วันหมดอายุ (ไม่บังคับ)" type="date" value={data.activity.expires_at} errorCode={show('expires_at')}
          onChange={(e) => set({ expires_at: e.target.value })} />
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">รายละเอียด (ไม่บังคับ)</span>
        <textarea className={`${fieldClass} py-2`} rows={3} maxLength={1000} value={data.activity.description} onChange={(e) => set({ description: e.target.value })} />
      </label>
      <div role="radiogroup" aria-label="แบบเกียรติบัตร" className="flex flex-wrap gap-3">
        {DESIGNS.map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={data.design === v} onClick={() => setData({ design: v })}
            className="min-h-11 rounded-full border border-field bg-paper px-5 font-medium transition-colors duration-150 hover:bg-surface aria-checked:border-primary aria-checked:bg-primary aria-checked:text-on-primary">
            {label}
          </button>
        ))}
      </div>
      {data.design === 'custom' && (
        <CustomTemplateField value={data.custom} onChange={(custom) => setData({ custom })} sampleName={data.picked[0]?.name ?? ''}
          upload={(file) => uploadImage({ kind: 'cert_background', institution_id: instId }, file)} />
      )}
      {data.design === 'template' && (
        <TemplatePicker instId={instId} value={data.tpl} onChange={(tpl) => setData({ tpl })}
          recipient={data.picked[0]?.name ?? ''} activity={data.activity.activity_name} />
      )}
      {data.design === 'file' && <FileField file={data.file} onChange={(file) => setData({ file })} />}
    </div>
  )
}

const MAX_FILE = 4 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg'

function FileField({ file, onChange }: { file: File | null; onChange: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pick = (f: File | undefined) => {
    if (!f) return
    // A dropped file skips the input's `accept`.
    if (!ACCEPT.split(',').includes(f.type)) return setError('file_type_not_allowed')
    if (f.size > MAX_FILE) return setError('file_too_large')
    setError(null)
    onChange(f)
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md bg-surface-sunk px-4 py-3">ไฟล์แบบนี้ออกได้ครั้งละ 1 คน เพราะในไฟล์มีชื่อผู้รับอยู่แล้ว ถ้าออกหลายคน ให้เลือกแม่แบบ</p>
      <div onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]) }}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-field p-8 text-center ${dragging ? 'bg-surface-sunk' : 'bg-paper'}`}>
        {file ? <p className="wrap-anywhere font-medium">{file.name} <span className="font-normal text-ink-soft">({Math.max(1, Math.round(file.size / 1024))} KB)</span></p> : <p>กดเลือกไฟล์เพื่ออัปโหลด หรือลากไฟล์มาวางที่นี่</p>}
        <Button type="button" variant="secondary" onClick={() => input.current?.click()}>{file ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์'}</Button>
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="เลือกไฟล์เกียรติบัตร" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        <p className="text-ink-soft">PDF, PNG หรือ JPG ไม่เกิน 4 MB</p>
      </div>
      <FormError code={error} />
    </div>
  )
}

/** The chosen file as it is, so staff check the name on it before it goes on chain (D-077). */
function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])
  if (!url) return null
  return file.type === 'application/pdf'
    ? <iframe title={`ตัวอย่าง ${file.name}`} src={`${url}#toolbar=0&navpanes=0`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />
    : <img src={url} alt={`ตัวอย่าง ${file.name}`} className="w-full rounded-md border border-rule" />
}

/* ② เลือกผู้รับ */

export function RecipientStep({ instId, data, setData }: { instId: string; data: IssueData; setData: (p: Partial<IssueData>) => void }) {
  const people = useQuery({ queryKey: ['recipients', instId], queryFn: () => listRecipients(instId) })
  const [q, setQ] = useState('')
  const picked = new Set(data.picked.map((p) => p.user_id))
  const needle = q.trim().toLowerCase()
  const shown = (people.data ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle))
  const total = peopleCount(data)
  const max = maxRecipients(data)
  // Members with no name, just refused: the name is printed for good and shown publicly, so the email never stands in.
  const [nameless, setNameless] = useState<string[]>([])

  const toggle = (p: Recipient) => {
    if (picked.has(p.user_id)) return setData({ picked: data.picked.filter((x) => x.user_id !== p.user_id) })
    if (!p.name.trim()) return setNameless([p.email])
    setNameless([])
    setData({ picked: [...data.picked, p], keys: withKeys(data.keys, [p.email]) })
  }
  const pickAll = () => {
    const free = shown.filter((p) => !picked.has(p.user_id))
    setNameless(free.filter((p) => !p.name.trim()).map((p) => p.email))
    const add = free.filter((p) => p.name.trim()).slice(0, Math.max(0, max - total))
    setData({ picked: [...data.picked, ...add], keys: withKeys(data.keys, add.map((p) => p.email)) })
    if (total + add.length >= max) focusCount() // this button switches off
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <TextField label="ค้นหาผู้รับ" type="search" placeholder="ชื่อ หรืออีเมล" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
        </div>
        <Button type="button" variant="secondary" onClick={pickAll} disabled={shown.length === 0 || total >= max}>เลือกทั้งหมดที่แสดง</Button>
        <Button type="button" variant="secondary" onClick={() => { setData({ picked: [] }); focusCount() }} disabled={data.picked.length === 0}>ล้างที่เลือก</Button>
      </div>
      <p id={COUNT_ID} tabIndex={-1} aria-live="polite" className="font-medium">เลือกแล้ว <span className="tabular">{total.toLocaleString('th-TH')}/{max}</span> คน</p>
      {nameless.length > 0 && (
        <p role="alert" className="wrap-anywhere rounded-md border border-field bg-surface-sunk p-3">
          ยังเลือกไม่ได้เพราะไม่มีชื่อในระบบ: <span className="font-semibold">{nameless.join(', ')}</span> ให้พิมพ์ชื่อและอีเมลในกล่อง “เพิ่มผู้รับที่ไม่ใช่สมาชิก” ด้านล่าง แล้วกด “เพิ่มผู้รับ”
        </p>
      )}
      {people.isPending && <SkeletonCards gridClass="grid gap-2" aspect="hidden" lines={2} count={4} framed />}
      {people.isError && <FormError code="network_error" />}
      {people.data?.length === 0 && <EmptyState title="สถาบันนี้ยังไม่มีสมาชิก">ให้คนส่งคำขอเข้าร่วมสถาบัน หรือนำเข้ารายชื่อจากไฟล์ CSV ด้านล่าง</EmptyState>}
      {people.data && people.data.length > 0 && shown.length === 0 && <EmptyState title={<>ไม่พบผู้รับที่ตรงกับ “{q}”</>} />}
      {shown.length > 0 && (
        <ul className="flex max-h-[28rem] flex-col overflow-y-auto rounded-md border border-field bg-paper">
          {shown.map((p) => (
            <li key={p.user_id} className="border-b border-rule last:border-b-0">
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-surface">
                <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={picked.has(p.user_id)} onChange={() => toggle(p)}
                  disabled={!picked.has(p.user_id) && total >= max} aria-label={`เลือก ${p.name.trim() || p.email}`} />
                <span className="size-10 shrink-0 overflow-hidden rounded-full border border-field"><ProfileCover small name={p.name.trim() || p.email} image={p.avatar_url} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="inline-flex items-center gap-2 font-medium">{p.name.trim() || '—'}{p.verified && <DocMarkBadge mark="ok" size="sm" />}</span>
                  <span className="wrap-anywhere text-ink-soft">{p.email} · {MEMBER_ROLE_LABEL[p.member_role]}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <ManualRecipient data={data} setData={setData} />
      <ExtraRecipients data={data} setData={setData} />
    </div>
  )
}

/** Someone who is not a member. A div, not a form: it sits inside the wizard's form. */
function ManualRecipient({ data, setData }: { data: IssueData; setData: (p: Partial<IssueData>) => void }) {
  const { name, email } = data.draft ?? { name: '', email: '' }
  const [error, setError] = useState<string | null>(null)
  const add = () => {
    if (!name.trim()) return setError('recipient_name_required')
    if (!validEmail(email)) return setError('invalid_email')
    if (emailsOf(data).includes(emailKey(email))) return setError('batch_duplicate')
    if (peopleCount(data) >= maxRecipients(data)) return setError(data.design === 'file' ? 'file_one_recipient' : 'batch_too_many_rows')
    setError(null)
    setData({ extra: [...data.extra, { id: crypto.randomUUID(), recipient_name: name.trim(), student_email: emailKey(email) }], keys: withKeys(data.keys, [email]), draft: undefined })
  }
  const onEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); add() } }
  return (
    <div role="group" aria-label="เพิ่มผู้รับที่ไม่ใช่สมาชิก" className="flex flex-col gap-3 rounded-md border border-rule p-4">
      <p className="font-medium">เพิ่มผู้รับที่ไม่ใช่สมาชิก</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField id={DRAFT_NAME_ID} label="ชื่อ-นามสกุลผู้รับ" value={name} maxLength={120} onChange={(e) => setData({ draft: { name: e.target.value, email } })} onKeyDown={onEnter} />
        <TextField id={DRAFT_EMAIL_ID} label="อีเมลผู้รับ" type="email" inputMode="email" value={email} onChange={(e) => setData({ draft: { name, email: e.target.value } })} onKeyDown={onEnter} />
      </div>
      <FormError code={error} />
      <Button type="button" variant="secondary" className="w-fit" onClick={add}>เพิ่มผู้รับ</Button>
    </div>
  )
}

/** Adds a filler activity_name column so a name + email list passes the batch parser. */
function withActivityColumn(text: string): string {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  return lines.map((l, i) => (i === 0 ? `${l},activity_name` : l.trim() ? `${l},-` : l)).join('\n')
}

/**
 * People outside the institution (e.g. guest participants): name + email from a CSV, one certificate each. A file is
 * taken whole or not at all, and a refused one holds the step: going on would issue without the people in it.
 */
function ExtraRecipients({ data, setData }: { data: IssueData; setData: (p: Partial<IssueData>) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const pick = async (f: File | undefined) => {
    if (!f) return
    const refuse = (code: string) => setData({ csv: { code, bad: [] } })
    const okFile = checkBatchFile(f)
    if (okFile !== true) return refuse(okFile)
    const text = decodeBatch(await f.arrayBuffer())
    if (text === null) return refuse('batch_file_encoding')
    // Only name + email matter here (the activity comes from step ①): a file without an activity column is fine.
    let r = parseBatch(text)
    if (!r.ok && r.code === 'batch_missing_columns') r = parseBatch(withActivityColumn(text))
    if (!r.ok) return refuse(r.code)
    const bad = r.rows.flatMap((x) => {
      const e = rowErrors({ ...x, activity_name: 'x', category: 'activity', expires_at: '', description: '' })
      return [e.recipient_name, e.student_email].flatMap((code) => (code ? [{ row: x.row, who: [x.recipient_name, x.student_email].filter(Boolean).join(' · '), code }] : []))
    })
    if (bad.length > 0) return setData({ csv: { code: 'batch_rows_invalid', bad } })
    const extra = [...data.extra, ...r.rows.map((x) => ({ id: x.id, recipient_name: x.recipient_name.trim(), student_email: x.student_email.trim() }))]
    setData({ extra, keys: withKeys(data.keys, extra.map((x) => x.student_email)), csv: undefined })
  }
  return (
    <div className="flex flex-col gap-2">
      <details className="rounded-md border border-rule p-4">
        <summary className="cursor-pointer font-medium">นำเข้ารายชื่อจากไฟล์ CSV</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-ink-soft">ใช้คอลัมน์ recipient_name (ชื่อ-นามสกุลผู้รับ) และ student_email (อีเมลผู้รับ) คอลัมน์อื่นในไฟล์จะไม่ถูกใช้ เพราะทุกใบใช้ข้อมูลกิจกรรมจากขั้นแรก</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => downloadCsvText('ตัวอย่างรายชื่อผู้รับเกียรติบัตร.csv', sampleCsv())}>ดาวน์โหลดไฟล์ตัวอย่าง</Button>
            <Button type="button" variant="secondary" onClick={() => input.current?.click()}>เลือกไฟล์ CSV</Button>
            <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="เลือกไฟล์ CSV"
              onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        </div>
      </details>
      {data.csv && (
        <div className="flex flex-col gap-3">
          <FormError code={data.csv.code} />
          {data.csv.bad.length > 0 && (
            <ul aria-label="รายชื่อที่ต้องแก้ในไฟล์" className="flex list-disc flex-col gap-1 pl-6">
              {data.csv.bad.map((b) => <li key={`${b.row}-${b.code}`} className="wrap-anywhere">{`ลำดับที่ ${b.row}: ${b.who} (${msgOf(b.code).title})`}</li>)}
            </ul>
          )}
          <Button type="button" variant="secondary" className="w-fit" onClick={() => { setData({ csv: undefined }); focusCount() }}>ไม่ใช้ไฟล์นี้</Button>
        </div>
      )}
      {data.extra.length > 0 && (
        <ul className="flex flex-col">
          {data.extra.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-2">
              <span className="wrap-anywhere"><span className="font-medium">{x.recipient_name}</span> <span className="text-ink-soft">{x.student_email}</span></span>
              <Button type="button" variant="secondary" onClick={() => { setData({ extra: data.extra.filter((y) => y.id !== x.id) }); focusCount() }}>นำออก</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CategorySelect({ value, error, onChange }: { value: string; error: string | undefined; onChange: (v: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">ประเภท</label>
      <select id={id} className={fieldClass} value={value} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined} onChange={(ev) => onChange(ev.target.value)}>
        {Object.entries(CATEGORY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {error && <p id={`${id}-err`} className="font-semibold">{msgOf(error).title}</p>}
    </div>
  )
}

/* ③ ตรวจทานและออก */

export function Review({ instId, data, setData, back, submitting }: {
  instId: string; data: IssueData; setData: (p: Partial<IssueData>) => void; back: () => void; submitting: boolean
}) {
  const rows = rowsOf(data)
  const n = rows.length
  const signer = data.tpl.signer_name.trim()
  const custom = data.design === 'custom' ? data.custom : null
  const first = rows[0]
  // Kept with the person it was made for: the first may change here, and the old sample must not stay under the new name.
  const [sample, setSample] = useState<{ id: string; url?: string; error?: string }>()
  const { url, error } = (sample && sample.id === first?.id ? sample : {}) as { url?: string; error?: string }
  // The sample is the real renderer with the first person's name (watermarked, nothing saved).
  useEffect(() => {
    if (!first || data.design === 'file') return
    let live = true
    let made: string | null = null
    void previewCertificate({
      institution_id: instId, template: data.tpl.template, recipient_name: first.recipient_name, activity_name: data.activity.activity_name.trim(),
      signer_name: signer || undefined, signer_title: signer ? data.tpl.signer_title.trim() || undefined : undefined,
      ...(custom ? { custom } : {}),
    }).then((r) => {
      if (!live) return
      if (!r.ok) return setSample({ id: first.id, error: r.code === 'internal_error' ? 'preview_failed' : r.code })
      made = URL.createObjectURL(r.data)
      setSample({ id: first.id, url: made })
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [instId, data.design, first?.id, first?.recipient_name, data.tpl.template, data.tpl.signer_title, data.activity.activity_name, signer, custom?.background_url, custom?.name_x, custom?.name_y, custom?.name_size, custom?.name_color]) // eslint-disable-line react-hooks/exhaustive-deps

  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  // Who already holds a certificate of this activity: a warning, never a block. An issuer is only given their own (RLS).
  const issued = useQuery({ queryKey: ['issued', instId], queryFn: () => listAllIssued(instId) })
  const onlyOwn = useAuth().memberships.find((m) => m.institution_id === instId)?.member_role === 'issuer'
  const activity = activityKey(data.activity.activity_name)
  const held = new Set((issued.data ?? [])
    .filter((c) => HELD.includes(c.status) && activityKey(c.activity_name) === activity)
    .map((c) => emailKey(c.student_email ?? '')))
  const again = rows.filter((r) => held.has(emailKey(r.student_email)))
  const removeHeld = () => {
    const picked = data.picked.filter((p) => !held.has(emailKey(p.email)))
    const extra = data.extra.filter((x) => !held.has(emailKey(x.student_email)))
    setData({ picked, extra })
    // Nobody left to send to: back to the recipients (the step heading takes the focus).
    if (picked.length + extra.length === 0) back()
    else document.getElementById(AMOUNT_ID)?.focus() // this button goes away
  }
  // 15–40 seconds for each certificate.
  const [fast, slow] = [15, 40].map((sec) => Math.max(1, Math.ceil((n * sec) / 60)))
  const items: [string, string][] = [
    // Issuing cannot be undone, and one person can belong to several institutions. No row rather than a blank one.
    ...(inst.data?.name ? [['สถาบัน', inst.data.name] as [string, string]] : []),
    ['จำนวนเกียรติบัตร', `${n.toLocaleString('th-TH')} ใบ (1 คน 1 ใบ)`],
    ['ชื่อกิจกรรม', data.activity.activity_name.trim()],
    ['ประเภท', CATEGORY_LABEL[data.activity.category as CertCategory] ?? data.activity.category],
    ...(data.activity.description.trim() ? [['รายละเอียด', data.activity.description.trim()] as [string, string]] : []),
    ['แบบเกียรติบัตร', data.design === 'file' ? data.file?.name ?? '' : custom ? 'แบบเกียรติบัตรของสถาบัน' : TEMPLATE_TITLE[data.tpl.template]],
    // An own design or file carries its own signature.
    ...(data.design === 'template' ? [['ผู้ลงนาม', signer ? [signer, data.tpl.signer_title.trim()].filter(Boolean).join(' · ') : 'ไม่ระบุ'] as [string, string]] : []),
    ...(data.activity.expires_at ? [['วันหมดอายุ', thaiDate(`${data.activity.expires_at}T23:59:59+07:00`)] as [string, string]] : []),
    ...(n === 1 && first ? [['ผู้รับ', `${first.recipient_name} · ${first.student_email}`] as [string, string]] : []),
    ['เวลาโดยประมาณ', `${fast === slow ? fast : `${fast}–${slow}`} นาที`],
  ]
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-md bg-surface p-4 sm:grid-cols-[auto_1fr]">
        {items.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-soft">{k}</dt>
            <dd {...(k === 'จำนวนเกียรติบัตร' ? { id: AMOUNT_ID, tabIndex: -1 } : {})} className="whitespace-pre-line break-words font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {issued.isPending || issued.isFetching ? <p role="status" className="text-ink-soft">ยังตรวจการออกซ้ำไม่เสร็จ กำลังโหลดรายการเกียรติบัตรที่ออกแล้ว</p>
        : issued.isError && <p role="alert" className="rounded-md border border-field bg-surface-sunk p-3">ตรวจการออกซ้ำไม่สำเร็จ เพราะโหลดรายการเกียรติบัตรที่ออกแล้วไม่ได้ ให้ตรวจที่หน้าเกียรติบัตรก่อนออก</p>}
      {onlyOwn && <p className="text-ink-soft">ตรวจการออกซ้ำได้เฉพาะใบที่คุณออก ใบที่คนอื่นในสถาบันออกไม่ได้ตรวจ</p>}
      {again.length > 0 && (
        <div role="group" aria-labelledby="held-title" className="flex flex-col gap-2 rounded-md border border-field bg-surface-sunk p-4">
          <p id="held-title" className="font-semibold">มีคนได้เกียรติบัตรของกิจกรรมนี้แล้ว</p>
          <p>ถ้าออกอีก คนต่อไปนี้จะได้เกียรติบัตรของกิจกรรมนี้ใบที่ 2</p>
          <ul className="flex list-disc flex-col gap-1 pl-6">
            {again.map((r) => <li key={r.id} className="wrap-anywhere">{r.recipient_name} <span>{r.student_email}</span></li>)}
          </ul>
          <Button type="button" variant="secondary" className="w-fit" disabled={submitting} onClick={removeHeld}>นำคนที่ได้แล้วออกจากรายชื่อ</Button>
        </div>
      )}
      {n > 1 && <details open className="rounded-md border border-rule p-4">
        <summary className="cursor-pointer font-medium">รายชื่อผู้รับ ({n.toLocaleString('th-TH')} คน)</summary>
        <ol className="mt-3 flex list-decimal flex-col gap-1 pl-6">
          {rows.map((r) => <li key={r.id} className="wrap-anywhere">{r.recipient_name} <span className="text-ink-soft">{r.student_email}</span></li>)}
        </ol>
      </details>}
      {data.design === 'file' ? data.file && <FilePreview file={data.file} /> : (
        <div className="flex flex-col gap-2">
          <p className="font-medium">ตัวอย่างใบแรก{first ? `: ${first.recipient_name}` : ''}</p>
          <FormError code={error} />
          {!url && !error && <div className="skel-block aspect-[842/595] w-full rounded-md" aria-label="กำลังสร้างตัวอย่าง" role="status" />}
          {url && <iframe title="ตัวอย่างเกียรติบัตรใบแรก" src={`${url}#toolbar=0&view=FitH`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />}
        </div>
      )}
    </div>
  )
}
