import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { takeCaptchaWhenReady } from '../../lib/captcha'
import { MAX_VERIFY_BYTES, parseCode, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import { PublicShell } from './PublicShell'
import { VerifyResultCard } from './VerifyResultCard'

type Mode = 'file' | 'code'

/** /verify (upload the original PDF or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  const [mode, setMode] = useState<Mode>('file')
  const [file, setFile] = useState<File | null>(null)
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

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'file') {
      if (!file) return setError('verify_file_required')
      if (file.size > MAX_VERIFY_BYTES || !(file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) return setError('file_invalid')
      void run({ file })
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
            {([['file', 'อัปโหลดไฟล์ต้นฉบับ'], ['code', 'กรอกรหัสตรวจสอบใบรับรอง']] as const).map(([m, label]) => (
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
              <label htmlFor="verify-file" className="font-medium">ไฟล์ใบรับรอง (PDF ไม่เกิน 4 MB)</label>
              <input
                id="verify-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null) }}
                className="min-h-11 rounded-md border border-rule bg-surface p-2 text-base"
              />
              <p className="text-sm text-ink-soft">ใช้ไฟล์ที่ดาวน์โหลดจากปุ่ม "ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)" ไฟล์ที่ถูกแก้ไขหรือสแกนใหม่จะตรวจสอบไม่ผ่าน</p>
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
    </PublicShell>
  )
}
