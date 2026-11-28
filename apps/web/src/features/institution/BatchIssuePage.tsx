import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { downloadCsvText } from '../../lib/csv'
import { thaiDate } from '../../lib/format'
import { msgOf } from '../../lib/messages'
import { notifyResult } from '../../lib/notify'
import { issueCertificate, retryCertificate, type CertCategory, type CertTemplate, type IssueInput } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import {
  BATCH_MAX_ROWS, CATEGORY_LABEL, checkBatchFile, cleanField, decodeBatch, duplicates, normaliseDate, parseBatch, resultCsv, sampleCsv, toIssueInput,
  validateRows, type BatchField, type BatchRow, type RowErrors, type RowOutcome, type RowStatus,
} from './batchCsv'
import { TemplatePicker, type TemplateChoice } from './TemplatePicker'

/** API: 20 issue calls/min/user (docs/api.md). A 429 waits out the window, then the same row is sent again. */
export const RATE_WAIT_SEC = 60
/** After a confirmed code, skip asking again for this long; useReauth itself decides when a new code is needed. */
const FRESH_MS = 60_000
/** Errors that would fail every remaining row the same way: stop and say so instead of burning through the list. */
const HALT = new Set(['unauthorized', 'forbidden', 'account_suspended', 'profile_missing', 'otp_required', 'institution_not_ready'])

type Data = { rows: BatchRow[]; fileName: string; tpl: TemplateChoice }
/** GLOSSARY §7 (D-050), same names as the TemplatePicker cards. */
const TEMPLATE_TITLE: Record<CertTemplate, string> = { classic: 'ทางการ', modern: 'ทันสมัย', minimal: 'มินิมอล', award: 'รางวัล' }
const fieldClass = 'min-h-12 w-full rounded-md border border-ink bg-paper px-4 text-base'

export function BatchIssuePage() {
  const { instId = '' } = useParams()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (inst.isPending) return <p>กำลังโหลด…</p>
  if (inst.isError || !inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
  if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
  return <BatchWizard instId={instId} />
}

/**
 * งานออกเกียรติบัตรหลายใบ (§8.2 batch row): no server queue — the browser sends one issue-certificate call per row,
 * in order, each with its own idempotency key, so a retry or a reload mid-call never issues the same row twice.
 */
function BatchWizard({ instId }: { instId: string }) {
  const { ensure, dialog } = useReauth()
  const initial = useMemo<Data>(() => ({ rows: [], fileName: '', tpl: { template: 'classic', signer_name: '', signer_title: '' } }), [])
  const steps: WizardStep<Data>[] = [
    {
      id: 'file', title: 'เลือกไฟล์รายชื่อ',
      description: `ดาวน์โหลดไฟล์ตัวอย่าง กรอกรายชื่อผู้รับ (ไม่เกิน ${BATCH_MAX_ROWS} คน) แล้วเลือกไฟล์ CSV นั้น`,
      render: ({ data, setData }) => <FileStep data={data} setData={setData} />,
      validate: (d) => (d.rows.length > 0 ? true : 'batch_file_required'),
    },
    {
      id: 'check', title: 'ตรวจสอบข้อมูล',
      description: 'แถวที่มีกรอบหนาต้องแก้ก่อน แก้ในหน้านี้ได้เลย หรือลบแถวที่ไม่ต้องการ',
      render: ({ data, setData }) => <CheckStep rows={data.rows} setRows={(rows) => setData({ rows })} />,
      validate: (d) => (d.rows.length === 0 ? 'batch_file_required' : validateRows(d.rows).size > 0 ? 'batch_rows_invalid' : true),
    },
    {
      id: 'template', title: 'เลือกแม่แบบเกียรติบัตร',
      description: 'ทุกใบในงานนี้ใช้แม่แบบและผู้ลงนามเดียวกัน ตัวอย่างเกียรติบัตรใช้ข้อมูลแถวแรก',
      render: ({ data, setData }) => (
        <TemplatePicker instId={instId} value={data.tpl} onChange={(tpl) => setData({ tpl })}
          recipient={data.rows[0]?.recipient_name ?? ''} activity={data.rows[0]?.activity_name ?? ''} />
      ),
    },
    {
      id: 'review', title: 'ตรวจทาน', description: 'ตรวจสรุปก่อนออกเกียรติบัตร ออกแล้วแก้ไขไม่ได้ ทำได้เพียงเพิกถอน',
      render: ({ data }) => <Review data={data} />,
    },
    {
      id: 'reauth', title: 'ยืนยันตัวตน', description: 'การออกเกียรติบัตรเป็นรายการสำคัญ ระบบจะขอรหัสยืนยัน 6 หลักทางอีเมลก่อนเริ่ม',
      render: ({ data }) => (
        <div className="flex flex-col gap-3 leading-relaxed">
          <p>ระบบจะออกเกียรติบัตร <strong className="tabular">{data.rows.length.toLocaleString('th-TH')} ใบ</strong> ทีละใบตามลำดับ</p>
          <p>ต้องเปิดหน้านี้ไว้จนเสร็จ ถ้างานใช้เวลานาน ระบบอาจขอให้ยืนยันตัวตนอีกครั้งระหว่างทาง แล้วทำต่อจากใบที่ค้างไว้</p>
        </div>
      ),
      nextLabel: 'ออกเกียรติบัตร',
      validate: async () => ((await ensure()) ? true : 'reauth_required'),
    },
    {
      id: 'run', title: 'ความคืบหน้า', description: 'อย่าปิดหรือออกจากหน้านี้จนกว่าจะเสร็จ ใบที่ออกแล้วจะไม่ถูกออกซ้ำ',
      lockBack: true, ownControls: true,
      render: ({ data }) => <BatchRun instId={instId} rows={data.rows} tpl={data.tpl} ensure={ensure} />,
    },
  ]
  return (
    <section className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="งานออกเกียรติบัตรหลายใบ" lead="ออกเกียรติบัตรให้ผู้รับหลายคนจากไฟล์ CSV ครั้งละไม่เกิน 50 ใบ ระบบสร้างไฟล์เกียรติบัตรและบันทึกลงบล็อกเชนทีละใบ" />
      <Wizard steps={steps} initial={initial} />
      {dialog}
    </section>
  )
}

/* ① ไฟล์ */

function FileStep({ data, setData }: { data: Data; setData: (p: Partial<Data>) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)

  const pick = async (f: File | undefined) => {
    if (!f) return
    const okFile = checkBatchFile(f)
    if (okFile !== true) return setError(okFile)
    setReading(true)
    const text = decodeBatch(await f.arrayBuffer())
    setReading(false)
    if (text === null) return setError('batch_file_encoding')
    const r = parseBatch(text)
    if (!r.ok) return setError(r.code)
    setError(null)
    setData({ rows: r.rows, fileName: f.name })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-md bg-paper p-4 leading-relaxed">
        <p>คอลัมน์ในไฟล์: <span className="font-medium">recipient_name</span> (ชื่อ-นามสกุลผู้รับ), <span className="font-medium">student_email</span> (อีเมลผู้รับ), <span className="font-medium">activity_name</span> (ชื่อกิจกรรม) — ต้องมี; <span className="font-medium">description</span>, <span className="font-medium">category</span>, <span className="font-medium">expires_at</span> — ไม่บังคับ</p>
        <p className="text-ink-soft">หัวคอลัมน์เป็นภาษาไทยก็ได้ เช่น ชื่อ-นามสกุลผู้รับ, อีเมลผู้รับ, ชื่อกิจกรรม, รายละเอียด, ประเภท, วันหมดอายุ</p>
        <Button type="button" variant="secondary" className="w-fit" onClick={() => downloadCsvText('ตัวอย่างรายชื่อผู้รับเกียรติบัตร.csv', sampleCsv())}>
          ดาวน์โหลดไฟล์ตัวอย่าง
        </Button>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setDragging(false); void pick(e.dataTransfer.files[0]) }}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center ${dragging ? 'border-ink bg-surface-sunk' : 'border-rule bg-paper'}`}
      >
        {data.rows.length > 0
          ? <p className="font-medium">{data.fileName} <span className="font-normal text-ink-soft">({data.rows.length.toLocaleString('th-TH')} แถว)</span></p>
          : <p>กดเลือกไฟล์ CSV หรือลากไฟล์มาวางที่นี่</p>}
        <Button type="button" variant="secondary" loading={reading} onClick={() => input.current?.click()}>{data.rows.length > 0 ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์'}</Button>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="เลือกไฟล์ CSV"
          onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        <p className="text-ink-soft">ไฟล์ .csv แบบ UTF-8 ไม่เกิน 1 MB และไม่เกิน {BATCH_MAX_ROWS} แถว</p>
      </div>
      <FormError code={error} />
    </div>
  )
}

/* ② ตรวจสอบข้อมูล */

const FIELD_LABEL: Record<BatchField, string> = {
  recipient_name: 'ชื่อ-นามสกุลผู้รับ', student_email: 'อีเมลผู้รับ', activity_name: 'ชื่อกิจกรรม',
  description: 'รายละเอียด (ไม่บังคับ)', category: 'ประเภท', expires_at: 'วันหมดอายุ (ไม่บังคับ)',
}

function CheckStep({ rows, setRows }: { rows: BatchRow[]; setRows: (rows: BatchRow[]) => void }) {
  const errors = useMemo(() => validateRows(rows), [rows])
  // Rows that start with a problem open for editing and stay open while being fixed (no collapse under the cursor).
  const [open, setOpen] = useState<Set<string>>(() => new Set(validateRows(rows).keys()))
  const [onlyBad, setOnlyBad] = useState(false)
  const dups = useMemo(() => duplicates(rows), [rows])

  const update = (id: string, field: BatchField, value: string) =>
    setRows(rows.map((r) => (r.id === id ? { ...r, [field]: cleanField(field, value) } : r)))
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const shown = onlyBad ? rows.filter((r) => errors.has(r.id)) : rows

  if (rows.length === 0) return <p>ไม่มีรายชื่อเหลืออยู่ กดย้อนกลับเพื่อเลือกไฟล์ใหม่</p>

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite">
          ทั้งหมด <strong className="tabular">{rows.length.toLocaleString('th-TH')}</strong> แถว
          {errors.size > 0 ? <> · ต้องแก้ <strong className="tabular">{errors.size.toLocaleString('th-TH')}</strong> แถว</> : ' · ข้อมูลครบทุกแถว'}
        </p>
        {errors.size > 0 && (
          <label className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-5" checked={onlyBad} onChange={(e) => setOnlyBad(e.target.checked)} />
            แสดงเฉพาะแถวที่ต้องแก้
          </label>
        )}
      </div>
      <ol className="flex flex-col gap-3">
        {shown.map((r) => (
          <RowCard key={r.id} r={r} e={errors.get(r.id)} editing={open.has(r.id)} dupOf={dups.get(r.id)}
            onToggle={() => toggle(r.id)} onChange={(f, v) => update(r.id, f, v)} onRemove={() => setRows(rows.filter((x) => x.id !== r.id))} />
        ))}
      </ol>
    </div>
  )
}

function RowCard({ r, e, editing, dupOf, onToggle, onChange, onRemove }: {
  r: BatchRow; e: RowErrors | undefined; editing: boolean; dupOf: number | undefined
  onToggle: () => void; onChange: (f: BatchField, v: string) => void; onRemove: () => void
}) {
  const headId = useId()
  const bad = !!e
  const problems = e ? Object.values(e).filter((c, i, a) => a.indexOf(c) === i) : []
  const date = normaliseDate(r.expires_at)
  return (
    <li aria-labelledby={headId} className={`flex flex-col gap-3 rounded-md p-4 ${bad ? 'border-2 border-ink bg-surface-sunk' : 'border border-rule bg-paper'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={headId} className="inline-flex items-center gap-2 font-medium">
          {bad && <CrossIcon size={18} className="text-void" />}
          แถวที่ {r.row}{bad && <span className="font-normal">· ต้องแก้</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" className="min-h-11 px-4" aria-expanded={editing} onClick={onToggle}>{editing ? 'ปิดการแก้ไข' : 'แก้ไข'}</Button>
          <Button type="button" variant="secondary" className="min-h-11 px-4" aria-label={`ลบแถวที่ ${r.row}`} onClick={onRemove}>ลบแถว</Button>
        </div>
      </div>
      {!editing && (
        <p className="break-words leading-relaxed">
          {r.recipient_name || '—'} · {r.student_email || '—'} · {r.activity_name || '—'}
          {r.category in CATEGORY_LABEL && <span className="text-ink-soft"> · {CATEGORY_LABEL[r.category as CertCategory]}</span>}
          {date && <span className="text-ink-soft"> · หมดอายุ {thaiDate(`${date}T00:00:00+07:00`)}</span>}
        </p>
      )}
      {problems.length > 0 && (
        <ul className="flex flex-col gap-1">
          {problems.map((c) => (
            <li key={c} className="font-semibold">{c === 'batch_duplicate' && dupOf ? `รายการซ้ำกับแถวที่ ${dupOf}` : msgOf(c).title}</li>
          ))}
        </ul>
      )}
      {/* Email as type="text": a native email check would block the wizard's ถัดไป silently instead of our row messages. */}
      {editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={FIELD_LABEL.recipient_name} value={r.recipient_name} maxLength={200} errorCode={e?.recipient_name} onChange={(ev) => onChange('recipient_name', ev.target.value)} />
          <TextField label={FIELD_LABEL.student_email} type="text" inputMode="email" autoComplete="off" spellCheck={false} value={r.student_email} errorCode={e?.student_email} onChange={(ev) => onChange('student_email', ev.target.value)} />
          <TextField label={FIELD_LABEL.activity_name} value={r.activity_name} maxLength={200} errorCode={e?.activity_name} onChange={(ev) => onChange('activity_name', ev.target.value)} />
          <CategorySelect value={r.category} error={e?.category} onChange={(v) => onChange('category', v)} />
          <TextField label={FIELD_LABEL.expires_at} type="date" value={date ?? ''} errorCode={e?.expires_at}
            hint={r.expires_at && !date ? `ค่าในไฟล์: ${r.expires_at}` : undefined} onChange={(ev) => onChange('expires_at', ev.target.value)} />
          <TextField label={FIELD_LABEL.description} value={r.description} errorCode={e?.description} onChange={(ev) => onChange('description', ev.target.value)} />
        </div>
      )}
    </li>
  )
}

function CategorySelect({ value, error, onChange }: { value: string; error: string | undefined; onChange: (v: string) => void }) {
  const id = useId()
  const known = value in CATEGORY_LABEL
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">{FIELD_LABEL.category}</label>
      <select id={id} className={fieldClass} value={known ? value : ''} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined} onChange={(ev) => onChange(ev.target.value)}>
        {!known && <option value="" disabled>เลือกประเภท (ค่าในไฟล์: {value})</option>}
        {Object.entries(CATEGORY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {error && <p id={`${id}-err`} className="font-semibold">{msgOf(error).title}</p>}
    </div>
  )
}

/* ④ ตรวจทาน */

function Review({ data }: { data: Data }) {
  const n = data.rows.length
  const activities = new Set(data.rows.map((r) => r.activity_name.trim()))
  const signer = data.tpl.signer_name.trim()
  const items: [string, string][] = [
    ['จำนวนเกียรติบัตร', `${n.toLocaleString('th-TH')} ใบ`],
    ['ไฟล์รายชื่อ', data.fileName],
    ['ชื่อกิจกรรม', activities.size === 1 ? [...activities][0]! : `${activities.size.toLocaleString('th-TH')} กิจกรรม`],
    ['แม่แบบเกียรติบัตร', TEMPLATE_TITLE[data.tpl.template]],
    ['ผู้ลงนาม', signer ? [signer, data.tpl.signer_title.trim()].filter(Boolean).join(' · ') : 'ไม่ระบุ'],
    ['เวลาโดยประมาณ', `${Math.max(1, Math.ceil((n * 15) / 60))}–${Math.max(1, Math.ceil((n * 40) / 60))} นาที`],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-md bg-paper p-4 sm:grid-cols-[auto_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-soft">{k}</dt>
          <dd className="break-words font-medium">{v}</dd>
        </div>
      ))}
    </dl>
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

function BatchRun({ instId, rows, tpl, ensure }: { instId: string; rows: BatchRow[]; tpl: TemplateChoice; ensure: () => Promise<boolean> }) {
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
      const step = await issueOne(toIssueInput(r, instId, tpl))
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
          aria-valuetext={`${finished} จาก ${rows.length} ใบ`} className="h-4 overflow-hidden rounded-full border border-ink bg-paper">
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
