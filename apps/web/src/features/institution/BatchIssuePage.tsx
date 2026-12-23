import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { downloadCsvText } from '../../lib/csv'
import { msgOf } from '../../lib/messages'
import { notifyResult } from '../../lib/notify'
import { issueCertificate, previewCertificate, retryCertificate, type CertCategory, type CertTemplate, type CustomLayout, type IssueInput } from '../../services/certificates'
import { uploadImage } from '../../services/images'
import { listRecipients, type Recipient } from '../../services/members'
import { ProfileCover } from '../../components/ProfileCover'
import { DocMarkBadge } from '../../components/CertThumb'
import { SkeletonCards, SkeletonPage } from '../../components/ui/Skeleton'
import { MEMBER_ROLE_LABEL } from '../../lib/labels'
import { initialChoice } from './templateChoice'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import {
  BATCH_MAX_ROWS, CATEGORY_LABEL, checkBatchFile, decodeBatch, parseBatch, resultCsv, rowErrors, sampleCsv, toIssueInput,
  type BatchRow, type RowErrors, type RowOutcome, type RowStatus,
} from './batchCsv'
import { TemplatePicker, type TemplateChoice } from './TemplatePicker'
import { CustomTemplateField } from './CustomTemplateField'
import { EmptyState } from '../../components/ui/EmptyState'

/** API: 20 issue calls/min/user (docs/api.md). A 429 waits out the window, then the same row is sent again. */
export const RATE_WAIT_SEC = 60
/** After a confirmed code, skip asking again for this long; useReauth itself decides when a new code is needed. */
const FRESH_MS = 60_000
/** Errors that would fail every remaining row the same way: stop and say so instead of burning through the list. */
const HALT = new Set(['unauthorized', 'forbidden', 'account_suspended', 'profile_missing', 'otp_required', 'institution_not_ready'])

type Activity = { activity_name: string; category: string; description: string; expires_at: string }
type Extra = { id: string; recipient_name: string; student_email: string }
/** useCustom: แบบเกียรติบัตรของสถาบัน (D-073) instead of a ready-made template; custom is set once a design is uploaded. */
type Data = { activity: Activity; tpl: TemplateChoice; useCustom: boolean; custom: CustomLayout | null; picked: Recipient[]; extra: Extra[]; keys: Record<string, string> }
const customOf = (d: Data) => (d.useCustom ? d.custom : null)
/** GLOSSARY §7 (D-050), same names as the TemplatePicker cards. */
const TEMPLATE_TITLE: Record<CertTemplate, string> = { classic: 'ทางการ', modern: 'ทันสมัย', minimal: 'มินิมอล', award: 'รางวัล' }
const fieldClass = 'min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base'

export function BatchIssuePage() {
  const { instId = '' } = useParams()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (inst.isPending) return <SkeletonPage />
  if (inst.isError || !inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
  if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
  return <BatchWizard instId={instId} defaults={initialChoice(inst.data)} />
}

/**
 * งานออกเกียรติบัตรหลายใบ (D-053, D-059): one activity + one แม่แบบเกียรติบัตร for many people, one certificate per person.
 * Recipients are ticked from the institution's members (or imported from CSV for people outside it). No server queue —
 * the browser sends one issue-certificate call per person, in order, each with its own idempotency key.
 */
function BatchWizard({ instId, defaults }: { instId: string; defaults: TemplateChoice }) {
  const { ensure, dialog } = useReauth()
  const initial = useMemo<Data>(() => ({
    activity: { activity_name: '', category: 'activity', description: '', expires_at: '' },
    tpl: defaults, useCustom: false, custom: null, picked: [], extra: [], keys: {},
  }), [defaults])
  const steps: WizardStep<Data>[] = [
    {
      id: 'activity', title: 'กิจกรรมและแม่แบบเกียรติบัตร',
      description: 'ทุกใบในงานนี้ใช้ชื่อกิจกรรม แม่แบบ และผู้ลงนามเดียวกัน ระบบใส่ชื่อผู้รับแต่ละคนให้เอง',
      render: ({ data, setData }) => <ActivityStep instId={instId} data={data} setData={setData} />,
      validate: (d) => (Object.keys(activityErrors(d.activity)).length ? 'batch_activity_invalid' : d.useCustom && !d.custom ? 'batch_background_missing' : true),
    },
    {
      id: 'recipients', title: 'เลือกผู้รับ',
      description: `ติ๊กเลือกคนในสถาบัน 1 คนได้ 1 ใบ ไม่เกิน ${BATCH_MAX_ROWS} คนต่องาน`,
      render: ({ data, setData }) => <RecipientStep instId={instId} data={data} setData={setData} />,
      validate: (d) => recipientsCheck(d),
    },
    {
      id: 'review', title: 'ตรวจทานและดูตัวอย่าง',
      description: 'ดูตัวอย่างใบแรกว่าถูกต้อง ออกแล้วแก้ไขไม่ได้ ทำได้เพียงเพิกถอน',
      render: ({ data }) => <Review instId={instId} data={data} />,
      nextLabel: 'ยืนยันและออกเกียรติบัตร',
      validate: async () => ((await ensure()) ? true : 'reauth_required'),
    },
    {
      id: 'run', title: 'ความคืบหน้า', description: 'อย่าปิดหรือออกจากหน้านี้จนกว่าจะเสร็จ ใบที่ออกแล้วจะไม่ถูกออกซ้ำ',
      lockBack: true, ownControls: true,
      render: ({ data }) => <BatchRun instId={instId} rows={rowsOf(data)} tpl={data.tpl} custom={customOf(data)} ensure={ensure} />,
    },
  ]
  return (
    <section className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="งานออกเกียรติบัตรหลายใบ" lead="ออกเกียรติบัตรของกิจกรรมเดียวให้หลายคนพร้อมกัน เลือกแม่แบบ ติ๊กเลือกผู้รับ ดูตัวอย่าง แล้วระบบสร้างและบันทึกลงบล็อกเชนทีละใบ" />
      <Wizard steps={steps} initial={initial} />
      {dialog}
    </section>
  )
}

const emailKey = (e: string) => e.trim().toLowerCase()

/** Activity fields checked with the same rules as a CSV row (a stand-in recipient fills the recipient fields). */
function activityErrors(a: Activity): RowErrors {
  const { recipient_name: _n, student_email: _e, ...rest } = rowErrors({ id: '', row: 0, recipient_name: 'x', student_email: 'x@x.co', ...a })
  return rest
}

function recipientsCheck(d: Data): true | string {
  const n = d.picked.length + d.extra.length
  if (n === 0) return 'batch_no_recipients'
  if (n > BATCH_MAX_ROWS) return 'batch_too_many_rows'
  const emails = [...d.picked.map((p) => emailKey(p.email)), ...d.extra.map((x) => emailKey(x.student_email))]
  if (new Set(emails).size !== emails.length) return 'batch_duplicate'
  return true
}

/** One BatchRow per person; the id is that person's idempotency key, fixed when they were picked. */
function rowsOf(d: Data): BatchRow[] {
  const people = [
    ...d.picked.map((p) => ({ name: p.name || p.email, email: p.email })),
    ...d.extra.map((x) => ({ name: x.recipient_name, email: x.student_email })),
  ]
  return people.map((p, i) => ({
    id: d.keys[emailKey(p.email)] ?? emailKey(p.email), row: i + 1,
    recipient_name: p.name, student_email: p.email, ...d.activity,
  }))
}

/** Keys for newly added people (kept for people already picked, so a re-pick never issues twice). */
function withKeys(keys: Record<string, string>, emails: string[]): Record<string, string> {
  const next = { ...keys }
  for (const e of emails) next[emailKey(e)] ??= crypto.randomUUID()
  return next
}

/* ① กิจกรรมและแม่แบบ */

function ActivityStep({ instId, data, setData }: { instId: string; data: Data; setData: (p: Partial<Data>) => void }) {
  const errors = activityErrors(data.activity)
  const set = (p: Partial<Activity>) => setData({ activity: { ...data.activity, ...p } })
  const [touched, setTouched] = useState(false)
  const show = (k: keyof RowErrors) => (touched ? errors[k] : undefined) ?? null
  return (
    <div className="flex flex-col gap-4" onBlur={() => setTouched(true)}>
      <TextField label="ชื่อกิจกรรม" value={data.activity.activity_name} maxLength={120} errorCode={show('activity_name')}
        onChange={(e) => set({ activity_name: e.target.value })} />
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
        {([[false, 'แม่แบบสำเร็จรูป'], [true, 'แบบเกียรติบัตรของสถาบัน']] as const).map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={data.useCustom === v} onClick={() => setData({ useCustom: v })}
            className="min-h-11 rounded-full border border-rule bg-surface px-4 font-medium transition-[border-color,box-shadow] duration-150 hover:border-ink aria-checked:border-ink aria-checked:shadow-[0_0_0_2px_var(--color-brand)]">
            {label}
          </button>
        ))}
      </div>
      {data.useCustom
        ? <CustomTemplateField value={data.custom} onChange={(custom) => setData({ custom })} sampleName={data.picked[0]?.name ?? ''}
            upload={(file) => uploadImage({ kind: 'cert_background', institution_id: instId }, file)} />
        : <TemplatePicker instId={instId} value={data.tpl} onChange={(tpl) => setData({ tpl })}
            recipient={data.picked[0]?.name ?? ''} activity={data.activity.activity_name} />}
    </div>
  )
}

/* ② เลือกผู้รับ */

function RecipientStep({ instId, data, setData }: { instId: string; data: Data; setData: (p: Partial<Data>) => void }) {
  const people = useQuery({ queryKey: ['recipients', instId], queryFn: () => listRecipients(instId) })
  const [q, setQ] = useState('')
  const picked = new Set(data.picked.map((p) => p.user_id))
  const needle = q.trim().toLowerCase()
  const shown = (people.data ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle))
  const total = data.picked.length + data.extra.length

  const toggle = (p: Recipient) => {
    if (picked.has(p.user_id)) return setData({ picked: data.picked.filter((x) => x.user_id !== p.user_id) })
    setData({ picked: [...data.picked, p], keys: withKeys(data.keys, [p.email]) })
  }
  const pickAll = () => {
    const add = shown.filter((p) => !picked.has(p.user_id)).slice(0, Math.max(0, BATCH_MAX_ROWS - total))
    setData({ picked: [...data.picked, ...add], keys: withKeys(data.keys, add.map((p) => p.email)) })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <TextField label="ค้นหาผู้รับ" type="search" placeholder="ชื่อ หรืออีเมล" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button type="button" variant="secondary" onClick={pickAll} disabled={shown.length === 0 || total >= BATCH_MAX_ROWS}>เลือกทั้งหมดที่แสดง</Button>
        <Button type="button" variant="secondary" onClick={() => setData({ picked: [] })} disabled={data.picked.length === 0}>ล้างที่เลือก</Button>
      </div>
      <p aria-live="polite" className="font-medium">เลือกแล้ว <span className="tabular">{total.toLocaleString('th-TH')}/{BATCH_MAX_ROWS}</span> คน</p>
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
                  disabled={!picked.has(p.user_id) && total >= BATCH_MAX_ROWS} aria-label={`เลือก ${p.name || p.email}`} />
                <span className="size-10 shrink-0 overflow-hidden rounded-full border border-field"><ProfileCover small name={p.name || p.email} image={p.avatar_url} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="inline-flex items-center gap-2 font-medium">{p.name || '—'}{p.verified && <DocMarkBadge mark="ok" size="sm" />}</span>
                  <span className="wrap-anywhere text-ink-soft">{p.email} · {MEMBER_ROLE_LABEL[p.member_role]}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <ExtraRecipients data={data} setData={setData} />
    </div>
  )
}

/** Adds a filler activity_name column so a name + email list passes the batch parser. */
function withActivityColumn(text: string): string {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  return lines.map((l, i) => (i === 0 ? `${l},activity_name` : l.trim() ? `${l},-` : l)).join('\n')
}

/** People outside the institution (e.g. guest participants): name + email from a CSV, one certificate each. */
function ExtraRecipients({ data, setData }: { data: Data; setData: (p: Partial<Data>) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const pick = async (f: File | undefined) => {
    if (!f) return
    const okFile = checkBatchFile(f)
    if (okFile !== true) return setError(okFile)
    const text = decodeBatch(await f.arrayBuffer())
    if (text === null) return setError('batch_file_encoding')
    // Only name + email matter here (the activity comes from step ①): a file without an activity column is fine.
    let r = parseBatch(text)
    if (!r.ok && r.code === 'batch_missing_columns') r = parseBatch(withActivityColumn(text))
    if (!r.ok) return setError(r.code)
    const bad = r.rows.find((x) => { const e = rowErrors({ ...x, activity_name: 'x', category: 'activity', expires_at: '', description: '' }); return e.recipient_name || e.student_email })
    if (bad) return setError('batch_rows_invalid')
    setError(null)
    const extra = [...data.extra, ...r.rows.map((x) => ({ id: x.id, recipient_name: x.recipient_name.trim(), student_email: x.student_email.trim() }))]
    setData({ extra, keys: withKeys(data.keys, extra.map((x) => x.student_email)) })
  }
  return (
    <details className="rounded-md border border-rule p-4" open={data.extra.length > 0}>
      <summary className="cursor-pointer font-medium">ผู้รับที่ไม่ใช่สมาชิก: นำเข้ารายชื่อจากไฟล์ CSV</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-ink-soft">ใช้คอลัมน์ recipient_name (ชื่อ-นามสกุลผู้รับ) และ student_email (อีเมลผู้รับ) คอลัมน์อื่นในไฟล์จะไม่ถูกใช้ เพราะทุกใบใช้ข้อมูลกิจกรรมจากขั้นแรก</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => downloadCsvText('ตัวอย่างรายชื่อผู้รับเกียรติบัตร.csv', sampleCsv())}>ดาวน์โหลดไฟล์ตัวอย่าง</Button>
          <Button type="button" variant="secondary" onClick={() => input.current?.click()}>เลือกไฟล์ CSV</Button>
          <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="เลือกไฟล์ CSV"
            onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        <FormError code={error} />
        {data.extra.length > 0 && (
          <ul className="flex flex-col">
            {data.extra.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-2">
                <span><span className="font-medium">{x.recipient_name}</span> <span className="text-ink-soft">{x.student_email}</span></span>
                <Button type="button" variant="secondary" onClick={() => setData({ extra: data.extra.filter((y) => y.id !== x.id) })}>นำออก</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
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

/* ③ ตรวจทานและดูตัวอย่าง */

function Review({ instId, data }: { instId: string; data: Data }) {
  const rows = rowsOf(data)
  const n = rows.length
  const signer = data.tpl.signer_name.trim()
  const custom = customOf(data)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const first = rows[0]
  // The sample is the real renderer with the first person's name (watermarked, nothing saved).
  useEffect(() => {
    if (!first) return
    let live = true
    let made: string | null = null
    void previewCertificate({
      institution_id: instId, template: data.tpl.template, recipient_name: first.recipient_name, activity_name: data.activity.activity_name.trim(),
      signer_name: signer || undefined, signer_title: signer ? data.tpl.signer_title.trim() || undefined : undefined,
      ...(custom ? { custom } : {}),
    }).then((r) => {
      if (!live) return
      if (!r.ok) return setError(r.code === 'internal_error' ? 'preview_failed' : r.code)
      made = URL.createObjectURL(r.data)
      setUrl(made)
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [instId, first?.recipient_name, data.tpl.template, data.tpl.signer_title, data.activity.activity_name, signer, custom?.background_url, custom?.name_x, custom?.name_y, custom?.name_size, custom?.name_color]) // eslint-disable-line react-hooks/exhaustive-deps

  const items: [string, string][] = [
    ['จำนวนเกียรติบัตร', `${n.toLocaleString('th-TH')} ใบ (1 คน 1 ใบ)`],
    ['ชื่อกิจกรรม', data.activity.activity_name.trim()],
    ['ประเภท', CATEGORY_LABEL[data.activity.category as CertCategory] ?? data.activity.category],
    ['แม่แบบเกียรติบัตร', custom ? 'แบบเกียรติบัตรของสถาบัน' : TEMPLATE_TITLE[data.tpl.template]],
    // The institution's design carries its own signature.
    ...(custom ? [] : [['ผู้ลงนาม', signer ? [signer, data.tpl.signer_title.trim()].filter(Boolean).join(' · ') : 'ไม่ระบุ'] as [string, string]]),
    ['เวลาโดยประมาณ', `${Math.max(1, Math.ceil((n * 15) / 60))}–${Math.max(1, Math.ceil((n * 40) / 60))} นาที`],
  ]
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-md bg-paper p-4 sm:grid-cols-[auto_1fr]">
        {items.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-ink-soft">{k}</dt><dd className="break-words font-medium">{v}</dd></div>
        ))}
      </dl>
      <details className="rounded-md border border-rule p-4">
        <summary className="cursor-pointer font-medium">รายชื่อผู้รับ ({n.toLocaleString('th-TH')} คน)</summary>
        <ol className="mt-3 flex list-decimal flex-col gap-1 pl-6">
          {rows.map((r) => <li key={r.id}>{r.recipient_name} <span className="text-ink-soft">{r.student_email}</span></li>)}
        </ol>
      </details>
      <div className="flex flex-col gap-2">
        <p className="font-medium">ตัวอย่างใบแรก{first ? `: ${first.recipient_name}` : ''}</p>
        <FormError code={error} />
        {!url && !error && <div className="skel-block aspect-[842/595] w-full rounded-md" aria-label="กำลังสร้างตัวอย่าง" role="status" />}
        {url && <iframe title="ตัวอย่างเกียรติบัตรใบแรก" src={`${url}#toolbar=0&view=FitH`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />}
      </div>
    </div>
  )
}

/* ⑥ ความคืบหน้า */

type Step = { kind: 'done'; out: RowOutcome } | { kind: 'again'; code: 'rate_limited' | 'reauth_required' } | { kind: 'halt'; code: string }

/** One row: issue (same key on every attempt). A replayed key whose certificate failed on chain goes to retry-chain-tx. */
async function issueOne(input: IssueInput): Promise<Step> {
  const r = await issueCertificate(input)
  if (!r.ok) {
    if (r.code === 'rate_limited' || r.code === 'reauth_required') return { kind: 'again', code: r.code }
    if (HALT.has(r.code)) return { kind: 'halt', code: r.code }
    if (r.code === 'chain_pending') return { kind: 'done', out: { status: 'pending', code: r.code } }
    return { kind: 'done', out: { status: 'failed', code: r.code } }
  }
  let res = r.data
  if (res.status === 'failed') {
    const again = await retryCertificate(res.id)
    if (!again.ok) {
      if (again.code === 'rate_limited' || again.code === 'reauth_required') return { kind: 'again', code: again.code }
      return { kind: 'done', out: { status: again.code === 'chain_pending' ? 'pending' : 'failed', code: again.code, certId: res.id } }
    }
    res = again.data
  }
  const { id, status } = res
  if (status === 'failed') return { kind: 'done', out: { status: 'failed', code: 'issue_failed', certId: id } }
  return { kind: 'done', out: { status: status === 'pending' ? 'pending' : 'success', certId: id } }
}

const sleep = (ms: number) => new Promise<void>((res) => { setTimeout(res, ms) })

const STATUS_LABEL: Record<RowStatus, string> = {
  waiting: 'รอ', running: 'กำลังบันทึก', success: 'สำเร็จ', pending: 'กำลังบันทึกลงบล็อกเชน', failed: 'ไม่สำเร็จ',
}

function StatusIcon({ s }: { s: RowStatus }) {
  if (s === 'success') return <CheckIcon size={20} className="text-seal" />
  if (s === 'failed') return <CrossIcon size={20} className="text-void" />
  if (s === 'pending') return <ClockIcon size={20} className="text-amber" />
  return <ClockIcon size={20} className={s === 'running' ? 'text-ink motion-safe:animate-pulse' : 'text-muted'} />
}

type Phase = 'running' | 'paused' | 'done'

function BatchRun({ instId, rows, tpl, custom, ensure }: { instId: string; rows: BatchRow[]; tpl: TemplateChoice; custom: CustomLayout | null; ensure: () => Promise<boolean> }) {
  const qc = useQueryClient()
  const [out, setOut] = useState<Record<string, RowOutcome>>(() => Object.fromEntries(rows.map((r) => [r.id, { status: 'waiting' as const }])))
  const outRef = useRef(out)
  const [phase, setPhase] = useState<Phase>('running')
  const [pauseCode, setPauseCode] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const stopRef = useRef(false)
  const started = useRef(false)
  const ensureRef = useRef(ensure)
  const freshUntil = useRef(0)
  useEffect(() => { ensureRef.current = ensure }, [ensure])

  const set = (id: string, o: RowOutcome) => {
    outRef.current = { ...outRef.current, [id]: o }
    setOut(outRef.current)
  }

  const pause = (code: string | null) => {
    setPauseCode(code)
    setPhase('paused')
    setStopping(false)
    setCountdown(0)
  }

  const run = async (queue: BatchRow[]) => {
    stopRef.current = false
    setStopping(false)
    setPauseCode(null)
    setPhase('running')
    for (const r of queue) set(r.id, { status: 'waiting' })
    let reauthTries = 0
    for (let i = 0; i < queue.length; i++) {
      const r = queue[i]!
      if (stopRef.current) return pause(null)
      if (Date.now() > freshUntil.current) {
        // The emailed-code window (5 min on the API) runs out on long runs: ask again, then carry on from this row.
        if (!(await ensureRef.current())) return pause('reauth_required')
        freshUntil.current = Date.now() + FRESH_MS
      }
      set(r.id, { status: 'running' })
      const step = await issueOne(toIssueInput(r, instId, tpl, custom))
      if (step.kind === 'again') {
        set(r.id, { status: 'waiting' })
        if (step.code === 'reauth_required') {
          freshUntil.current = 0
          if (++reauthTries > 1) return pause('reauth_required')
        } else {
          for (let s = RATE_WAIT_SEC; s > 0; s--) {
            if (stopRef.current) return pause(null)
            setCountdown(s)
            await sleep(1000)
          }
          setCountdown(0)
        }
        i--
        continue
      }
      reauthTries = 0
      if (step.kind === 'halt') {
        set(r.id, { status: 'waiting' })
        return pause(step.code)
      }
      set(r.id, step.out)
    }
    setPhase('done')
    setStopping(false)
    const all = Object.values(outRef.current)
    const ok = all.filter((o) => o.status === 'success' || o.status === 'pending').length
    notifyResult(all.some((o) => o.status === 'failed') ? { ok: false, code: 'batch_issue_partial' } : { ok: true, data: null }, `ออกเกียรติบัตรแล้ว ${ok.toLocaleString('th-TH')} ใบ`)
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
  }

  const start = useEffectEvent(() => {
    stopRef.current = false
    if (started.current) return // StrictMode re-runs effects: start the run only once
    started.current = true
    freshUntil.current = Date.now() + FRESH_MS // step ⑤ has just confirmed
    void run(rows)
  })
  useEffect(() => {
    start()
    // Leaving the page in-app: finish the row in flight, send nothing more.
    return () => { stopRef.current = true }
  }, [])

  const busy = phase === 'running'
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const list = rows.map((r) => ({ r, o: out[r.id] ?? { status: 'waiting' as const } }))
  const count = (s: RowStatus) => list.filter((x) => x.o.status === s).length
  const finished = list.filter((x) => x.o.status === 'success' || x.o.status === 'pending' || x.o.status === 'failed').length
  const failed = list.filter((x) => x.o.status === 'failed').map((x) => x.r)
  const left = list.filter((x) => x.o.status === 'waiting' || x.o.status === 'running').map((x) => x.r)
  const pct = rows.length ? Math.round((finished / rows.length) * 100) : 0
  const download = () => downloadCsvText(`ผลการออกเกียรติบัตร-${new Date().toISOString().slice(0, 10)}.csv`, resultCsv(rows, out))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p aria-live="polite" className="font-medium">
          ออกแล้ว <span className="tabular">{finished.toLocaleString('th-TH')}/{rows.length.toLocaleString('th-TH')}</span> ใบ
          {phase === 'done' && ' · เสร็จสิ้น'}
        </p>
        <div role="progressbar" aria-label="ความคืบหน้าการออกเกียรติบัตร" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={finished}
          aria-valuetext={`${finished} จาก ${rows.length} ใบ`} className="h-4 overflow-hidden rounded-full border border-field bg-paper">
          <div className="h-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
        </div>
        {busy && countdown > 0 && (
          <p aria-live="polite">ระบบให้ออกเกียรติบัตรได้ไม่เกิน 20 ใบต่อนาที จะทำต่อใน <span className="tabular">{countdown}</span> วินาที</p>
        )}
      </div>

      {phase === 'done' && (
        <div className="flex flex-col gap-1 rounded-md bg-paper p-4">
          <p className="font-display text-xl">สรุปผล</p>
          <p>
            สำเร็จ <strong className="tabular">{count('success').toLocaleString('th-TH')}</strong> ใบ
            {count('pending') > 0 && <> · กำลังบันทึกลงบล็อกเชน <strong className="tabular">{count('pending').toLocaleString('th-TH')}</strong> ใบ</>}
            {' · '}ไม่สำเร็จ <strong className="tabular">{count('failed').toLocaleString('th-TH')}</strong> ใบ
          </p>
          {count('pending') > 0 && <p className="text-ink-soft">ใบที่กำลังบันทึกลงบล็อกเชน ระบบจะปิดงานให้เอง ตรวจสถานะได้ที่หน้าเอกสารที่อัปโหลด ไม่ต้องออกซ้ำ</p>}
        </div>
      )}
      {phase === 'paused' && (
        <div className="flex flex-col gap-3">
          {pauseCode ? <FormError code={pauseCode} /> : <p className="font-medium">หยุดแล้ว เหลืออีก {left.length.toLocaleString('th-TH')} ใบที่ยังไม่ได้ออก</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {busy && (
          <Button variant="secondary" disabled={stopping} onClick={() => { stopRef.current = true; setStopping(true) }}>
            {stopping ? 'จะหยุดเมื่อใบนี้เสร็จ…' : 'หยุดหลังใบนี้'}
          </Button>
        )}
        {phase === 'paused' && left.length > 0 && <Button onClick={() => void run(left)}>ดำเนินการต่อ (เหลือ {left.length.toLocaleString('th-TH')} ใบ)</Button>}
        {phase === 'done' && failed.length > 0 && <Button onClick={() => void run(failed)}>ลองอีกครั้งเฉพาะที่ไม่สำเร็จ ({failed.length.toLocaleString('th-TH')})</Button>}
        {!busy && <Button variant="secondary" onClick={download}>ดาวน์โหลดไฟล์ผลการออกเกียรติบัตร</Button>}
        {!busy && <Link to={`/institution/${instId}/issued`} className="inline-flex min-h-11 items-center underline">ดูเอกสารที่อัปโหลด</Link>}
        {phase === 'done' && <Link to={`/institution/${instId}/jobs`} reloadDocument className="inline-flex min-h-11 items-center underline">เริ่มงานใหม่</Link>}
      </div>

      <ol aria-label="สถานะรายแถว" className="flex flex-col divide-y divide-ink/15 rounded-md border border-rule bg-paper">
        {list.map(({ r, o }) => (
          <li key={r.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="break-words"><span className="tabular text-ink-soft">แถวที่ {r.row}</span> · {r.recipient_name}</p>
              <p className="break-all text-ink-soft">{r.student_email}</p>
            </div>
            <div className="flex flex-col sm:items-end">
              <p className="inline-flex items-center gap-2 font-medium"><StatusIcon s={o.status} />{STATUS_LABEL[o.status]}</p>
              {o.status === 'failed' && o.code && <p className="text-ink-soft sm:text-right">{msgOf(o.code).title}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
