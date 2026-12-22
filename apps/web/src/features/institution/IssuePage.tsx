import { CertCode } from '../../components/CertCode'
import { CertShareDialog } from '../me/ShareDialogs'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { PageHeader } from '../../components/ui/PageHeader'
import { thaiDate } from '../../lib/format'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { issueCertificate, retryCertificate, type IssueResult } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { initialChoice, type TemplateChoice } from './templateChoice'
import { TemplatePicker } from './TemplatePicker'
import { checkIssueDetails, checkRecipient, expiresIso, type IssueForm as IssueFormData } from './validation'
import { SkeletonPage } from '../../components/ui/Skeleton'

const CATEGORY_LABEL: Record<IssueFormData['category'], string> = {
  activity: 'กิจกรรม', academic: 'วิชาการ', training: 'การอบรม', skill: 'ทักษะ', award: 'รางวัล', other: 'อื่น ๆ',
}
const fieldClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'

export function IssuePage() {
  const { instId = '' } = useParams()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (inst.isPending) return <SkeletonPage />
  if (inst.isError || !inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
  if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
  return <IssueForm instId={instId} instName={inst.data.name} defaults={initialChoice(inst.data)} />
}

type Mode = 'upload' | 'generate'
const MAX_FILE = 4 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg'

/**
 * Book fig 19 (D-042): one form — institution name (auto), activity name, the certificate file, upload date (auto), บันทึก.
 * "ให้ระบบสร้าง" keeps the original flow (the API renders the PDF with a QR code). Either way the file's hash goes on chain.
 */
function IssueForm({ instId, instName, defaults }: { instId: string; instName: string; defaults: TemplateChoice }) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const fileInput = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<Mode>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<IssueResult | null>(null)
  // One key per form: a retry after a network error returns the same certificate instead of issuing twice.
  const [data, setDataState] = useState<IssueFormData>(() => ({
    activity_name: '', category: 'activity', description: '', expires_at: '',
    recipient_name: '', student_email: '', idempotency_key: crypto.randomUUID(),
  }))
  const setData = (p: Partial<IssueFormData>) => setDataState((d) => ({ ...d, ...p }))
  const [tpl, setTpl] = useState<TemplateChoice>(defaults)
  // D-077: a local preview of the chosen file, as on the learner's upload page. Revoked when the file changes.
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setFileUrl(null)
    const url = URL.createObjectURL(file)
    setFileUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const pick = (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_FILE) return setError('file_too_large')
    setError(null)
    setFile(f)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const bad = checkIssueDetails(data) !== true ? checkIssueDetails(data) : checkRecipient(data) !== true ? checkRecipient(data) : mode === 'upload' && !file ? 'certificate_file_required' : null
    setError(typeof bad === 'string' ? bad : null)
    if (typeof bad === 'string') return
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await issueCertificate({
      institution_id: instId, recipient_name: data.recipient_name.trim(), activity_name: data.activity_name.trim(),
      description: data.description.trim() || undefined, student_email: data.student_email.trim().toLowerCase(),
      category: data.category, expires_at: expiresIso(data.expires_at), idempotency_key: data.idempotency_key,
      ...(mode === 'generate' ? {
        template: tpl.template,
        signer_name: tpl.signer_name.trim() || undefined,
        signer_title: tpl.signer_name.trim() ? tpl.signer_title.trim() || undefined : undefined,
      } : {}),
    }, mode === 'upload' ? file ?? undefined : undefined)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setResult(r.data)
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
  }

  if (result) {
    return (
      <section className="flex max-w-3xl flex-col gap-6">
        <PageHeader title="อัปโหลดเกียรติบัตร" />
        <div className="rounded-lg bg-surface p-6 shadow-card"><IssueOutcome instId={instId} result={result} activityName={data.activity_name.trim()} onRetried={setResult} /></div>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="อัปโหลดเกียรติบัตร" lead="ระบบจะบันทึกลายนิ้วมือของไฟล์ลงบล็อกเชน ใช้เวลาประมาณ 15–40 วินาที กรุณาอย่าปิดหน้านี้" />
      <div className={`grid items-start gap-8 ${mode === 'upload' ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : 'max-w-3xl'}`}>
      <form onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-col gap-5 rounded-lg bg-surface p-6 shadow-card">
        <TextField label="ชื่อสถาบัน" value={instName} readOnly />
        <TextField label="ชื่อกิจกรรม" value={data.activity_name} onChange={(e) => setData({ activity_name: e.target.value })} required maxLength={120} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">ไฟล์เกียรติบัตร</legend>
          <div role="radiogroup" aria-label="วิธีสร้างไฟล์" className="inline-flex flex-wrap gap-1 self-start rounded-md border border-ink bg-paper p-1">
            {([['upload', 'อัปโหลดไฟล์ของสถาบัน'], ['generate', 'ให้ระบบสร้างเกียรติบัตร']] as const).map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setError(null) }}
                className="min-h-11 rounded-[calc(var(--r-md)-4px)] px-4 font-medium transition-colors duration-150 hover:bg-surface aria-checked:bg-ink aria-checked:text-on-dark">
                {label}
              </button>
            ))}
          </div>
          {mode === 'upload' ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e: DragEvent) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]) }}
              className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center ${dragging ? 'border-ink bg-surface-sunk' : 'border-rule bg-paper'}`}
            >
              {file
                ? <p className="font-medium">{file.name} <span className="font-normal text-ink-soft">({Math.max(1, Math.round(file.size / 1024))} KB)</span></p>
                : <p>กดเลือกไฟล์เพื่ออัปโหลด หรือลากไฟล์มาวางที่นี่</p>}
              <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()}>{file ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์'}</Button>
              <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" aria-label="เลือกไฟล์เกียรติบัตร"
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
              <p className="text-ink-soft">PDF, PNG หรือ JPG ไม่เกิน 4 MB</p>
            </div>
          ) : (
            <TemplatePicker instId={instId} value={tpl} onChange={setTpl} recipient={data.recipient_name} activity={data.activity_name} />
          )}
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="ชื่อ-นามสกุลผู้รับ" value={data.recipient_name} onChange={(e) => setData({ recipient_name: e.target.value })} required maxLength={120} />
          <TextField label="อีเมลผู้รับ" type="email" inputMode="email" hint="เกียรติบัตรจะเข้าแฟ้มสะสมผลงานของเจ้าของอีเมลนี้" value={data.student_email} onChange={(e) => setData({ student_email: e.target.value })} required />
        </div>

        <details className="border-y border-rule py-4">
          <summary className="cursor-pointer font-medium">ตัวเลือกเพิ่มเติม</summary>
          <div className="mt-4 flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-medium">ประเภท</span>
              <select className={fieldClass} value={data.category} onChange={(e) => setData({ category: e.target.value as IssueFormData['category'] })}>
                {Object.entries(CATEGORY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-medium">รายละเอียด (ไม่บังคับ)</span>
              <textarea className={`${fieldClass} py-2`} rows={3} maxLength={1000} value={data.description} onChange={(e) => setData({ description: e.target.value })} />
            </label>
            <TextField label="วันหมดอายุ (ไม่บังคับ)" type="date" value={data.expires_at} onChange={(e) => setData({ expires_at: e.target.value })} />
          </div>
        </details>

        <TextField label="วันที่อัปโหลด" value={thaiDate(new Date().toISOString())} readOnly aria-readonly="true" tabIndex={-1}
          className="cursor-not-allowed bg-surface-sunk! text-ink-soft" hint="ระบบบันทึกวันที่จากเซิร์ฟเวอร์ตอนกดบันทึก แก้ไขไม่ได้" />
        <FormError code={error} />
        {busy && <IssueWait />}
        <Button type="submit" loading={busy} className="w-fit self-end">บันทึก</Button>
      </form>
      {mode === 'upload' && <FilePreview file={file} url={fileUrl} />}
      </div>
      {dialog}
    </section>
  )
}

/** Side preview for an uploaded certificate file (D-077): image or PDF as chosen, so staff check it before recording on chain. */
function FilePreview({ file, url }: { file: File | null; url: string | null }) {
  return (
    <aside aria-label="ตัวอย่างไฟล์" className="flex min-w-0 flex-col gap-3 rounded-lg bg-paper p-4 shadow-card lg:sticky lg:top-24">
      <h2 className="font-display text-xl">ตัวอย่าง</h2>
      <div className="grid aspect-[3/4] place-items-center overflow-hidden rounded-md border border-ink bg-surface-sunk lg:aspect-[4/5]">
        {file && url
          ? file.type.startsWith('image/')
            ? <img src={url} alt={`ตัวอย่าง ${file.name}`} className="size-full object-contain" />
            : file.type === 'application/pdf'
              ? <iframe src={`${url}#toolbar=0&navpanes=0`} title={`ตัวอย่าง ${file.name}`} className="size-full bg-paper" />
              : <p className="p-6 text-center text-ink-soft">แสดงตัวอย่างไฟล์ชนิดนี้ไม่ได้</p>
          : <p className="max-w-[32ch] p-6 text-center text-ink-soft">เลือกไฟล์แล้วตัวอย่างจะแสดงที่นี่ ตรวจชื่อผู้รับบนไฟล์ก่อนกดบันทึก</p>}
      </div>
    </aside>
  )
}

/** §8.1: issue always reports its outcome in full; failed → retry (retry-chain-tx asks the chain first, so no double issue). */
function IssueOutcome({ instId, result, activityName, onRetried }: { instId: string; result: IssueResult; activityName: string; onRetried: (r: IssueResult) => void }) {
  const { ensure, dialog } = useReauth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ok = result.status === 'verified' || result.status === 'unclaimed'
  const [sharing, setSharing] = useState(false)

  const retry = async () => {
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await retryCertificate(result.id)
    setBusy(false)
    if (r.ok) onRetried(r.data)
    else setError(r.code)
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="inline-flex items-center gap-3 font-display text-2xl">
        {ok ? <CheckIcon size={28} className="text-seal" /> : result.status === 'failed' ? <CrossIcon size={28} className="text-void" /> : <ClockIcon size={28} className="text-amber" />}
        {ok ? 'ออกเกียรติบัตรแล้ว' : result.status === 'failed' ? 'บันทึกลงบล็อกเชนไม่สำเร็จ' : 'กำลังบันทึกลงบล็อกเชน'}
      </p>
      <p className="inline-flex items-center gap-2">สถานะ: <CertStatusBadge status={result.status} /></p>
      {result.status === 'pending' && <p>ตรวจสถานะได้ที่หน้าเอกสารที่อัปโหลด ไม่ต้องอัปโหลดซ้ำ</p>}
      {ok && (
        <div className="flex flex-col gap-2 rounded-md bg-paper p-4">
          <CertCode id={result.id} />
          <p className="text-ink-soft">ผู้รับหรือใครก็ได้นำรหัสนี้ไปใส่ที่หน้าตรวจสอบเกียรติบัตร หรือสแกนคิวอาร์โค้ดบนเกียรติบัตร</p>
        </div>
      )}
      <FormError code={error} />
      <div className="flex flex-wrap gap-3">
        {result.status === 'failed' && <Button loading={busy} onClick={() => void retry()}>ลองอีกครั้ง</Button>}
        {ok && <Button onClick={() => setSharing(true)}>แชร์</Button>}
        <Link to={`/institution/${instId}/issued`} className="inline-flex min-h-11 items-center underline">ดูเอกสารที่อัปโหลด</Link>
        <Link to={`/institution/${instId}/issue`} reloadDocument className="inline-flex min-h-11 items-center underline">อัปโหลดเกียรติบัตรใบใหม่</Link>
      </div>
      <CertShareDialog cert={sharing ? { id: result.id, activity_name: activityName, ipfs_cid: result.cid } : null} onClose={() => setSharing(false)} />
      {dialog}
    </div>
  )
}

/** While an issue request runs: seconds so far against the usual 15–40 s, so a slow chain never looks frozen (D-061 R4). */
function IssueWait() {
  const [sec, setSec] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setSec((v) => v + 1), 1000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-md bg-surface-sunk px-4 py-3">
      <span className="font-medium">กำลังบันทึกลงบล็อกเชน…<span aria-hidden="true"> ผ่านไป <span className="tabular">{sec}</span> วินาที</span></span>
      <span className="text-ink-soft">ปกติใช้เวลา 15–40 วินาที กรุณาอย่าปิดหน้านี้</span>
    </p>
  )
}
