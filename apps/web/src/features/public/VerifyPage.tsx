import { KeepWords } from '../../components/ui/KeepWords'
import { usePageTitle } from '../../lib/usePageTitle'
import { useState, type DragEvent, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { StatusSeal } from '../../components/StatusSeal'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { TextField } from '../../components/ui/TextField'
import { captchaReady, captchaSiteKey, takeCaptchaWhenReady } from '../../lib/captcha'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { parseCode, verifyBatch, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import { PublicShell } from './PublicShell'
import { VerifyResultCard, VerifySkeleton } from './VerifyResultCard'
import type { Checked } from './verify/pipeline'
import { CopyResult } from './verify/CopyResult'

const SKIP_REASON = {
  unsupported: 'ไม่ใช่ไฟล์ PDF หรือรูปภาพ',
  too_large: 'ใหญ่เกิน 20 MB',
  nested_zip: 'เป็น ZIP ซ้อนใน ZIP',
  too_many: 'เกิน 10 ไฟล์ต่อครั้ง',
} as const

type Mode = 'file' | 'code'
export const FILE_LABEL = 'ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)'
const LEGEND: SealStatus[] = ['verified', 'revoked', 'expired', 'unverified']
const CAPTCHA_WAIT = 'ติ๊กช่อง "ยืนยันว่าคุณเป็นมนุษย์" ด้านบนเพื่อเริ่มตรวจสอบ'

/** /verify (upload the original PDF or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  usePageTitle('ตรวจสอบเกียรติบัตร')
  // A link whose id is not a certificate id opens the code form with that id filled in to fix (review #5).
  const linkQuery = id ? parseCode(id) : null
  const badLink = id !== undefined && linkQuery === null
  const [mode, setMode] = useState<Mode>(badLink ? 'code' : 'file')
  const [files, setFiles] = useState<File[]>([])
  const [step, setStep] = useState<string | null>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [code, setCode] = useState(badLink ? id : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(badLink ? 'verify_code_invalid' : null)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [dragging, setDragging] = useState(false)

  const pick = (list: File[]) => { setFiles(list); setError(null); setChecked(null) }
  const drop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setDragging(false)
    pick(Array.from(e.dataTransfer.files))
  }

  const check = async (q: VerifyQuery): Promise<{ ok: true; data: VerifyResult } | { ok: false; code: string }> =>
    verifyCertificate(q, (await takeCaptchaWhenReady()) ?? '')

  // Ask for the CAPTCHA up front so the wait is never shown as "checking the blockchain"; null = not solved in time.
  const solveCaptcha = async (): Promise<string | null> => {
    if (!captchaReady()) setStep(CAPTCHA_WAIT)
    const t = await takeCaptchaWhenReady()
    setStep(null)
    return t ?? (captchaSiteKey ? null : '')
  }

  const run = async (q: VerifyQuery) => {
    setBusy(true)
    setError(null)
    setResult(null)
    const t = await solveCaptcha()
    if (t === null) {
      setBusy(false)
      return setError('captcha_missing')
    }
    const r = await verifyCertificate(q, t)
    setBusy(false)
    if (r.ok) setResult(r.data)
    else setError(r.code)
  }

  // From a QR code: check once as soon as the page opens (no refetch on focus; "ลองอีกครั้ง" refetches).
  const fromLink = useQuery({
    queryKey: ['verify-link', id],
    queryFn: () => check(linkQuery!),
    enabled: linkQuery !== null,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const linkError = linkQuery ? (fromLink.isError ? 'network_error' : fromLink.data && !fromLink.data.ok ? fromLink.data.code : null) : null
  const shown = fromLink.data?.ok ? fromLink.data.data : result

  // Files are read, hashed and compared in the browser; only hashes and QR ids go to the API (D-035).
  const runFiles = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    setChecked(null)
    try {
      const t = await solveCaptcha()
      if (t === null) return setError('captcha_missing')
      const { checkFiles } = await import('./verify/pipeline')
      const r = await checkFiles(files, (b) => verifyBatch(b, t), setStep)
      if (r.ok) setChecked(r.data)
      else setError(r.code)
    } catch {
      setError('internal_error')
    } finally {
      setBusy(false)
      setStep(null)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'file') {
      if (!files.length) return setError('verify_file_required')
      void runFiles()
    } else {
      if (!code.trim()) return setError('verify_code_required')
      const q = parseCode(code)
      if (!q) return setError('verify_code_invalid')
      void run(q)
    }
  }

  return (
    <PublicShell>
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
        <SectionLabel as="h1" className="shrink-0 text-[2.6875rem] md:text-[3.75rem]">ตรวจสอบเกียรติบัตร</SectionLabel>
        <p className="max-w-[46ch] text-lg">
          <KeepWords>ระบบเทียบลายนิ้วมือไฟล์กับบันทึกบนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้ ไม่ต้องมีบัญชีก็ตรวจสอบได้</KeepWords>
        </p>
      </header>

      {!linkQuery && (
        <div className="grid grid-cols-1 items-start gap-10 print:hidden lg:grid-cols-[1.35fr_1fr]">
          <form onSubmit={submit} className="flex flex-col gap-5">
            <fieldset className="grid grid-cols-2 gap-1 rounded-md border border-field bg-paper p-1">
              <legend className="sr-only">วิธีตรวจสอบ</legend>
              {([['file', 'อัปโหลดไฟล์'], ['code', 'กรอกรหัสตรวจสอบเกียรติบัตร']] as const).map(([m, label]) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setError(null) }}
                  className="min-h-12 rounded-[calc(var(--r-md)-4px)] px-3 text-center font-medium leading-snug transition-colors duration-150 hover:bg-surface aria-pressed:bg-primary aria-pressed:text-on-primary">
                  <KeepWords>{label}</KeepWords>
                </button>
              ))}
            </fieldset>

            <div key={mode} className="animate-step flex flex-col gap-2">
              {mode === 'file' ? (
                <>
                  <label htmlFor="verify-file"
                    onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={drop}
                    data-dragging={dragging || undefined}
                    className="flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed border-field bg-paper px-6 py-10 text-center transition-colors duration-150 hover:bg-brand/30 data-[dragging]:bg-brand/40">
                    <span aria-hidden="true" className="grid size-14 place-items-center rounded-full border border-field bg-brand">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
                      </svg>
                    </span>
                    <span className="max-w-full text-lg font-medium wrap-anywhere">
                      {files.length ? files.map((f) => f.name).join(', ') : <>เลือกไฟล์ <span className="whitespace-nowrap">หรือลากมาวางที่นี่</span></>}
                    </span>
                    <span id="verify-file-label" className="text-ink-soft">{FILE_LABEL}</span>
                    <input id="verify-file" type="file" multiple aria-labelledby="verify-file-label" className="sr-only"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,application/pdf,image/png,image/jpeg,image/webp,application/zip"
                      onChange={(e) => pick(Array.from(e.target.files ?? []))} />
                  </label>
                  <p className="text-ink-soft"><KeepWords>ไฟล์ต้นฉบับจะได้ผลตรวจสอบทันที ส่วนไฟล์ที่ถูกลดขนาด สแกน หรือถ่ายรูป ระบบจะอ่านคิวอาร์โค้ดแล้วเทียบกับต้นฉบับให้ ไฟล์ไม่ถูกส่งออกจากเครื่องของคุณ</KeepWords></p>
                </>
              ) : (
                <TextField label="รหัสตรวจสอบเกียรติบัตร" hint="รหัสหรือลิงก์ที่พิมพ์ใต้คิวอาร์โค้ดบนเกียรติบัตร" value={code} onChange={(e) => { setCode(e.target.value); setError(null) }} />
              )}
            </div>

            <CaptchaWidget />
            {step && <p role="status" className="text-ink-soft">{step}</p>}
            <FormError code={error} />
            <Button type="submit" loading={busy} className="w-full sm:w-auto sm:self-start">ตรวจสอบเกียรติบัตร</Button>
          </form>

          <aside aria-labelledby="legend" className="flex flex-col gap-4">
            <h2 id="legend" className="text-[1.625rem] md:text-[1.875rem]">ผลการตรวจสอบมี 4 แบบ</h2>
            <ul className="flex flex-col">
              {LEGEND.map((st) => (
                <li key={st} className="flex items-center gap-4 border-t border-rule py-4 last:border-b">
                  <StatusSeal status={st} size={52} stamp={false} />
                  <span className="flex flex-col">
                    <span className="font-medium">{SEAL_STATUS[st].label}</span>
                    <span className="text-ink-soft">{SEAL_STATUS[st].detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-ink-soft">แต่ละผลแยกกันด้วยรูปทรงและสัญลักษณ์ ไม่ได้ดูจากสีอย่างเดียว</p>
          </aside>
        </div>
      )}

      {linkQuery && (
        <>
          <CaptchaWidget />
          {fromLink.isFetching && <VerifySkeleton />}
          <FormError code={linkError} />
          {linkError && <Button variant="secondary" onClick={() => void fromLink.refetch()} className="self-start">ลองอีกครั้ง</Button>}
        </>
      )}

      {shown && <VerifyResultCard result={shown} />}
      {checked && (
        <div className="flex flex-col gap-6">
          {checked.outcomes.map((o, i) => (
            <div key={`${o.name}-${i}`} className="flex flex-col gap-2">
              {checked.outcomes.length > 1 && <p className="wrap-anywhere text-sm text-ink-soft">ไฟล์ {o.name}</p>}
              <CopyResult o={o} headingId={`verify-result-${i}`} />
            </div>
          ))}
          {checked.skipped.length > 0 && (
            <section aria-labelledby="verify-skipped" className="rounded-lg bg-surface-sunk p-4">
              <h2 id="verify-skipped" className="font-semibold">ไฟล์ที่ไม่ได้ตรวจสอบ</h2>
              <ul className="mt-2 list-disc pl-6">
                {checked.skipped.map((k) => <li key={k.name} className="wrap-anywhere">{k.name}: {SKIP_REASON[k.reason]}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </PublicShell>
  )
}
