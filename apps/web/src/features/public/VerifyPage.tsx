import { useState, type DragEvent, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { StatusSeal } from '../../components/StatusSeal'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { TextField } from '../../components/ui/TextField'
import { takeCaptchaWhenReady } from '../../lib/captcha'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { MAX_VERIFY_BYTES, parseCode, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import { PublicShell } from './PublicShell'
import { VerifyResultCard } from './VerifyResultCard'

type Mode = 'file' | 'code'
const LEGEND: SealStatus[] = ['verified', 'revoked', 'expired', 'unverified']

/** /verify (upload the original PDF or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  const [mode, setMode] = useState<Mode>('file')
  const [file, setFile] = useState<File | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [dragging, setDragging] = useState(false)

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

  const pick = (f: File | null) => { setFile(f); setError(null) }
  const drop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0] ?? null)
  }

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
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
        <SectionLabel as="h1" className="shrink-0 text-[2.6875rem] md:text-[3.75rem]">ตรวจสอบใบรับรอง</SectionLabel>
        <p className="max-w-[46ch] text-lg">
          ระบบเทียบลายนิ้วมือไฟล์กับบันทึกบนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้ ไม่ต้องมีบัญชีก็ตรวจสอบได้
        </p>
      </header>

      {!id && (
        <div className="grid items-start gap-10 lg:grid-cols-[1.35fr_1fr]">
          <form onSubmit={submit} className="flex flex-col gap-5 rounded-lg bg-surface p-6 shadow-card md:p-10">
            <fieldset className="grid grid-cols-2 gap-1 rounded-md border border-ink bg-paper p-1">
              <legend className="sr-only">วิธีตรวจสอบ</legend>
              {([['file', 'อัปโหลดไฟล์ต้นฉบับ'], ['code', 'กรอกรหัสตรวจสอบใบรับรอง']] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => { setMode(m); setError(null) }}
                  className="min-h-12 rounded-[calc(var(--r-md)-4px)] px-3 text-center font-medium leading-snug transition-colors duration-150 hover:bg-surface aria-pressed:bg-ink aria-pressed:text-on-dark"
                >
                  {label}
                </button>
              ))}
            </fieldset>

            <div key={mode} className="animate-step flex flex-col gap-2">
              {mode === 'file' ? (
                <>
                  <label
                    htmlFor="verify-file"
                    onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={drop}
                    data-dragging={dragging || undefined}
                    className="flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed border-ink bg-paper px-6 py-10 text-center transition-colors duration-150 hover:bg-brand/30 data-[dragging]:bg-brand has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
                  >
                    <span aria-hidden="true" className="grid size-14 place-items-center rounded-full border border-ink bg-brand">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
                      </svg>
                    </span>
                    <span className="text-lg font-medium break-all">{file ? file.name : <>เลือกไฟล์ใบรับรอง <span className="whitespace-nowrap">หรือลากมาวางที่นี่</span></>}</span>
                    <span id="verify-file-label" className="text-sm text-ink-soft">ไฟล์ใบรับรอง (PDF ไม่เกิน 4 MB)</span>
                    <input
                      id="verify-file"
                      type="file"
                      accept=".pdf,application/pdf"
                      aria-labelledby="verify-file-label"
                      onChange={(e) => pick(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-sm text-ink-soft">ใช้ไฟล์ที่ดาวน์โหลดจากปุ่ม "ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)" ไฟล์ที่ถูกแก้ไขหรือสแกนใหม่จะตรวจสอบไม่ผ่าน</p>
                </>
              ) : (
                <TextField
                  label="รหัสตรวจสอบใบรับรอง"
                  hint="รหัสใต้คิวอาร์โค้ดบนใบรับรอง หรือวางลิงก์ตรวจสอบทั้งลิงก์"
                  value={code}
                  onChange={(e) => { setCode(e.target.value); setError(null) }}
                  autoComplete="off"
                  spellCheck={false}
                />
              )}
            </div>

            <CaptchaWidget />
            <FormError code={error} />
            <Button type="submit" loading={busy} className="min-h-14 w-full text-lg">ตรวจสอบใบรับรอง</Button>
          </form>

          <aside aria-labelledby="legend" className="flex flex-col gap-5">
            <h2 id="legend" className="text-[1.625rem] md:text-[1.875rem]">ผลการตรวจสอบมี 4 แบบ</h2>
            <ul className="flex flex-col">
              {LEGEND.map((st) => (
                <li key={st} className="flex items-center gap-4 border-t border-ink py-4 last:border-b">
                  <StatusSeal status={st} size={52} stamp={false} />
                  <span className="flex flex-col">
                    <span className="font-medium">{SEAL_STATUS[st].label}</span>
                    <span className="text-sm text-ink-soft">{SEAL_STATUS[st].detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-ink-soft">แต่ละผลแยกกันด้วยรูปทรงและสัญลักษณ์ ไม่ได้ดูจากสีอย่างเดียว</p>
          </aside>
        </div>
      )}

      {id && (
        <>
          <CaptchaWidget />
          {fromLink.isFetching && <p role="status" className="text-lg text-ink-soft">กำลังตรวจสอบ…</p>}
          <FormError code={linkError} />
          {linkError && linkQuery && <Button variant="secondary" onClick={() => void fromLink.refetch()} className="self-start">ลองอีกครั้ง</Button>}
        </>
      )}

      {shown && <VerifyResultCard result={shown} />}
    </PublicShell>
  )
}
