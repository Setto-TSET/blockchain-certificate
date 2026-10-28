import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { takeCaptchaWhenReady } from '../../lib/captcha'
import { parseCode, verifyBatch, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import { PublicShell } from './PublicShell'
import { VerifyResultCard } from './VerifyResultCard'
import type { Checked } from './verify/pipeline'
import { CopyResult } from './verify/CopyResult'

const SKIP_REASON = {
  unsupported: 'ไม่ใช่ไฟล์ PDF หรือรูปภาพ',
  too_large: 'ใหญ่เกิน 20 MB',
  nested_zip: 'เป็น ZIP ซ้อนใน ZIP',
  too_many: 'เกิน 10 ไฟล์ต่อครั้ง',
} as const

type Mode = 'file' | 'code'

/** /verify (upload the original PDF or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  const [mode, setMode] = useState<Mode>('file')
  const [files, setFiles] = useState<File[]>([])
  const [step, setStep] = useState<string | null>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResult | null>(null)

  const check = async (q: VerifyQuery): Promise<{ ok: true; data: VerifyResult } | { ok: false; code: string }> =>
    verifyCertificate(q, (await takeCaptchaWhenReady()) ?? '')

  const run = async (q: VerifyQuery) => {
    setBusy(true)
    setError(null)
    setResult(null)
    const r = await check(q)
    setBusy(false)
    if (r.ok) setResult(r.data)
    else setError(r.code)
  }

  // From a QR code: check once as soon as the page opens (no refetch on focus; "ลองอีกครั้ง" refetches).
  const linkQuery = id ? parseCode(id) : null
  const fromLink = useQuery({
    queryKey: ['verify-link', id],
    queryFn: () => check(linkQuery!),
    enabled: linkQuery !== null,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const linkError = id ? (linkQuery === null ? 'verify_code_invalid' : fromLink.isError ? 'network_error' : fromLink.data && !fromLink.data.ok ? fromLink.data.code : null) : null
  const shown = id ? (fromLink.data?.ok ? fromLink.data.data : null) : result

  // Files are read, hashed and compared in the browser; only hashes and QR ids go to the API (D-035).
  const runFiles = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    setChecked(null)
    try {
      const { checkFiles } = await import('./verify/pipeline')
      const r = await checkFiles(files, async (b) => verifyBatch(b, (await takeCaptchaWhenReady()) ?? ''), setStep)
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
      const q = parseCode(code)
      if (!q) return setError('verify_code_invalid')
      void run(q)
    }
  }

  return (
    <PublicShell>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl md:text-4xl">ตรวจสอบใบรับรอง</h1>
        <p className="max-w-[60ch] text-ink-soft">
          ระบบเทียบลายนิ้วมือไฟล์กับบันทึกบนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้ ไม่ต้องมีบัญชีก็ตรวจสอบได้
        </p>
      </div>

      {!id && (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">วิธีตรวจสอบ</legend>
            {([['file', 'อัปโหลดไฟล์'], ['code', 'กรอกรหัสตรวจสอบใบรับรอง']] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => { setMode(m); setError(null) }}
                className="min-h-11 rounded-md border border-rule px-3 aria-pressed:border-ink aria-pressed:bg-surface-sunk aria-pressed:font-semibold"
              >
                {label}
              </button>
            ))}
          </fieldset>

          {mode === 'file' ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="verify-file" className="font-medium">ไฟล์ใบรับรอง (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)</label>
              <input
                id="verify-file"
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,application/pdf,image/png,image/jpeg,image/webp,application/zip"
                onChange={(e) => { setFiles(Array.from(e.target.files ?? [])); setError(null) }}
                className="min-h-11 rounded-md border border-rule bg-surface p-2 text-base"
              />
              <p className="text-sm text-ink-soft">
                ไฟล์ต้นฉบับจะได้ผลตรวจสอบแล้ว ส่วนไฟล์ที่ถูกลดขนาด สแกน หรือถ่ายรูป ระบบจะอ่าน QR แล้วเทียบกับต้นฉบับให้
                ไฟล์ไม่ถูกส่งออกจากเครื่องของคุณ
              </p>
            </div>
          ) : (
            <TextField
              label="รหัสตรวจสอบใบรับรอง"
              hint="รหัสใต้ QR บนใบรับรอง หรือวางลิงก์ตรวจสอบทั้งลิงก์"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(null) }}
              autoComplete="off"
              spellCheck={false}
            />
          )}

          <CaptchaWidget />
          {step && <p role="status" className="text-ink-soft">{step}</p>}
          <FormError code={error} />
          <Button type="submit" loading={busy}>ตรวจสอบใบรับรอง</Button>
        </form>
      )}

      {id && (
        <>
          <CaptchaWidget />
          {fromLink.isFetching && <p role="status" className="text-ink-soft">กำลังตรวจสอบ…</p>}
          <FormError code={linkError} />
          {linkError && linkQuery && <Button variant="secondary" onClick={() => void fromLink.refetch()}>ลองอีกครั้ง</Button>}
        </>
      )}

      {shown && <VerifyResultCard result={shown} />}
      {checked && (
        <div className="flex flex-col gap-6">
          {checked.outcomes.map((o, i) => (
            <div key={`${o.name}-${i}`} className="flex flex-col gap-2">
              {checked.outcomes.length > 1 && <p className="break-all text-sm text-ink-soft">ไฟล์ {o.name}</p>}
              <CopyResult o={o} headingId={`verify-result-${i}`} />
            </div>
          ))}
          {checked.skipped.length > 0 && (
            <section aria-labelledby="verify-skipped" className="rounded-lg bg-surface-sunk p-4">
              <h2 id="verify-skipped" className="font-semibold">ไฟล์ที่ไม่ได้ตรวจสอบ</h2>
              <ul className="mt-2 list-disc pl-6">
                {checked.skipped.map((k) => <li key={k.name} className="break-all">{k.name}: {SKIP_REASON[k.reason]}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </PublicShell>
  )
}
