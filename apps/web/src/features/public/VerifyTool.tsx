import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { Chain } from '../../components/ui/Chain'
import { FormError } from '../../components/ui/FormError'
import { KeepWords } from '../../components/ui/KeepWords'
import { TextField } from '../../components/ui/TextField'
import { captchaReady, captchaSiteKey, takeCaptchaWhenReady } from '../../lib/captcha'
import { parseCode, verifyBatch, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import type { Result } from '../auth/session'
import { PAGE } from './PublicChrome'
import { Results, ResultsLoading, type Shown } from './Results'
import { sortViews, viewOf } from './verify/results'

const CAPTCHA_WAIT = 'ติ๊กช่อง “ยืนยันว่าคุณเป็นมนุษย์” ด้านบนเพื่อเริ่มตรวจสอบ'
const CHECKING = 'กำลังตรวจสอบกับบล็อกเชน…'
const FILE_LABEL = 'ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)'
/** Problems of the chosen file or code itself: trying the same one again cannot help. */
const WRONG_INPUT = /^verify_/

type Job = { kind: 'files'; files: File[] } | { kind: 'code'; query: VerifyQuery }
const oneResult = (result: VerifyResult): Shown => ({ views: [{ name: null, result, copy: null }], skipped: [] })

/**
 * Check a certificate, on the home page, /verify and /verify/:id. The answer replaces the form and `children`
 * (the rest of the page). `art` fills the left half on a wide screen, with the heading over
 * the file box on the right; a file dropped on it is checked too. Files are read, hashed and compared in the browser; only hashes and ids go to the API (D-035).
 */
export function VerifyTool({ id, art, children }: { id?: string; art?: (state: { takesFiles: boolean; busy: boolean }) => ReactNode; children?: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  // A link whose id is not a certificate id opens the code form with that id filled in to fix (review #5).
  const linkQuery = id ? parseCode(id) : null
  const badLink = id !== undefined && linkQuery === null
  const [mode, setMode] = useState<'file' | 'code'>(badLink ? 'code' : 'file')
  const [code, setCode] = useState(badLink ? id : '')
  const [job, setJob] = useState<Job | null>(null)
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(badLink ? 'verify_code_invalid' : null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [dragging, setDragging] = useState(false)
  // Coming back from an answer: put the keyboard on the file field again.
  const [refocus, setRefocus] = useState(Boolean((location.state as { again?: boolean } | null)?.again))
  const fileField = useRef<HTMLInputElement>(null)
  const run = useRef(0) // the newest check; a slower, older answer is dropped
  const busy = step !== null
  // /verify/:id: the CAPTCHA has not been solved yet.
  const [waiting, setWaiting] = useState(Boolean(captchaSiteKey))
  // A widget whose script failed to load never gives a token: after a missing one, a retry mounts a new widget.
  const [widget, setWidget] = useState(0)
  const missed = useRef(false)
  const retried = useRef(false) // the person pressed “ลองอีกครั้ง” on a link
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => () => { run.current++ }, [])
  useEffect(() => { if (refocus && !shown) fileField.current?.focus() }, [refocus, shown])

  // The field was disabled during the check, which drops keyboard focus: give it somewhere to go.
  useEffect(() => {
    if (error && job) (box.current?.querySelector<HTMLElement>('[data-retry]') ?? box.current?.querySelector('input'))?.focus()
  }, [error, job])

  const renewCaptcha = () => {
    // Solved after the wait ran out: that token is good, keep it.
    if (missed.current && !captchaReady()) setWidget((n) => n + 1)
    missed.current = false
  }

  const start = async (next: Job) => {
    renewCaptcha()
    const mine = ++run.current
    const stale = () => run.current !== mine
    setJob(next)
    setError(null)
    setStep(captchaSiteKey ? CAPTCHA_WAIT : CHECKING)
    let r: Result<Shown>
    try {
      const token = await takeCaptchaWhenReady(stale)
      if (stale()) return
      if (!captchaSiteKey || token) setStep(CHECKING) // the CAPTCHA is done, stop asking for it
      if (captchaSiteKey && !token) {
        missed.current = true
        r = { ok: false, code: 'captcha_missing' }
      } else if (next.kind === 'code') {
        const a = await verifyCertificate(next.query, token ?? '')
        r = a.ok ? { ok: true, data: oneResult(a.data) } : a
      } else {
        const { checkFiles } = await import('./verify/pipeline')
        const a = await checkFiles(next.files, (b) => verifyBatch(b, token ?? ''), (s) => { if (!stale()) setStep(s) })
        r = a.ok ? { ok: true, data: { views: sortViews(a.data.outcomes.map(viewOf)), skipped: a.data.skipped } } : a
      }
    } catch {
      r = { ok: false, code: 'internal_error' }
    }
    if (stale()) return
    setStep(null)
    if (r.ok) setShown(r.data)
    else setError(r.code)
  }

  // From a QR code: check once as soon as the page opens (no refetch on focus; "ลองอีกครั้ง" refetches).
  const link = useQuery({
    queryKey: ['verify-link', id],
    // Leaving the page aborts `signal`: take no token from the next page's widget and send nothing.
    queryFn: async ({ signal }): Promise<Result<VerifyResult>> => {
      setWaiting(Boolean(captchaSiteKey))
      const token = await takeCaptchaWhenReady(() => signal.aborted)
      signal.throwIfAborted()
      setWaiting(false)
      if (captchaSiteKey && !token) {
        missed.current = true
        return { ok: false, code: 'captcha_missing' }
      }
      return verifyCertificate(linkQuery!, token ?? '')
    },
    enabled: linkQuery !== null, retry: false, staleTime: Infinity, gcTime: 0,
  })

  // The button is gone while the link is checked again: put the keyboard on the new one. Never on the first load.
  useEffect(() => {
    if (!link.isFetching && retried.current) box.current?.querySelector<HTMLElement>('[data-retry]')?.focus()
  }, [link.isFetching])

  const again = () => {
    if (id !== undefined) return navigate('/verify', { state: { again: true } })
    setShown(null)
    setJob(null)
    setMode('file')
    setCode('')
    setRefocus(true)
    document.documentElement.scrollTop = 0
  }

  const answer = link.data?.ok ? oneResult(link.data.data) : shown
  if (answer) return <Results shown={answer} onAgain={again} />

  if (linkQuery) {
    const linkError = link.isError ? 'network_error' : link.data && !link.data.ok ? link.data.code : null
    return (
      <div ref={box} className={`${PAGE} flex flex-col gap-6 pt-6 pb-16 md:pt-8`}>
        <h1 className="text-[1.875rem] font-semibold">ตรวจสอบเกียรติบัตร</h1>
        <CaptchaWidget key={widget} />
        {link.isFetching && waiting && <p role="status" className="flex items-center gap-2"><span aria-hidden="true" className="spinner" />{CAPTCHA_WAIT}</p>}
        {link.isFetching ? <ResultsLoading /> : (
          <>
            <FormError code={linkError} />
            <div className="flex flex-wrap gap-3">
              <Button data-retry="" onClick={() => { retried.current = true; renewCaptcha(); void link.refetch() }}>ลองอีกครั้ง</Button>
              <Button variant="secondary" onClick={again}>ตรวจสอบใบอื่น</Button>
            </div>
          </>
        )}
      </div>
    )
  }

  const pick = (files: File[]) => { if (files.length && !busy) void start({ kind: 'files', files }) }
  const submitCode = (e: FormEvent) => {
    e.preventDefault()
    setJob(null)
    if (!code.trim()) return setError('verify_code_required')
    const query = parseCode(code)
    if (!query) return setError('verify_code_invalid')
    void start({ kind: 'code', query })
  }
  const switchMode = () => {
    setMode(mode === 'file' ? 'code' : 'file')
    setJob(null)
    setError(null)
  }

  const takesFiles = mode === 'file' && !busy
  const drop = {
    onDragOver: (e: DragEvent) => { e.preventDefault(); if (takesFiles) setDragging(true) },
    onDragLeave: () => setDragging(false),
    onDrop: (e: DragEvent) => { e.preventDefault(); setDragging(false); if (mode === 'file') pick(Array.from(e.dataTransfer.files)) },
  }

  return (
    <>
      <section aria-labelledby="verify-title" className="bg-brand">
        <div className={`${PAGE} grid grid-cols-1 items-center gap-8 py-8 md:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12 ${art ? 'min-[85rem]:grid-cols-[minmax(0,1fr)_clamp(38rem,40vw,44rem)] min-[85rem]:gap-x-12 min-[85rem]:gap-y-6 min-[85rem]:py-10' : ''}`}>
          <div className={`flex flex-col items-start gap-5 ${art ? 'min-[85rem]:col-start-2' : ''}`}>
            <h1 id="verify-title" className="text-[1.875rem] font-semibold md:text-[2.75rem]"><span className="block"><KeepWords>เกียรติบัตรใบนี้จริงหรือไม่</KeepWords></span>{' '}<span className="block">รู้ผลได้ที่นี่</span></h1>
            <div className={`flex flex-col items-start gap-5 ${art ? 'min-[85rem]:w-full min-[85rem]:flex-row min-[85rem]:items-center min-[85rem]:justify-between min-[85rem]:gap-4' : ''}`}>
              <p className="max-w-[46ch] text-lg"><KeepWords>ระบบเทียบลายนิ้วมือไฟล์กับบันทึกบนบล็อกเชน ไม่ต้องมีบัญชี</KeepWords></p>
              <Button variant="secondary" disabled={busy} onClick={switchMode} className="shrink-0">{mode === 'file' ? 'กรอกรหัสแทน' : 'เลือกไฟล์แทน'}</Button>
            </div>
          </div>
          <div
            ref={box}
            {...drop}
            data-dragging={dragging || undefined}
            className={`flex min-w-0 flex-col gap-4 rounded-lg border-2 border-dashed border-field bg-paper p-5 transition-colors duration-150 data-[dragging]:bg-surface-sunk md:p-8 ${art ? 'min-[85rem]:col-start-2' : ''}`}>
            {mode === 'file' ? (
              <>
                <label htmlFor="verify-file" className={`flex flex-col items-center gap-3 rounded-md text-center has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-focus ${busy ? 'cursor-progress' : 'cursor-pointer'}`}>
                  <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-brand">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V5M7 10l5-5 5 5M5 19h14" /></svg>
                  </span>
                  <span className="max-w-full text-xl font-semibold wrap-anywhere">
                    {busy && job?.kind === 'files' ? job.files.map((f) => f.name).join(', ') : <>เลือกไฟล์ <span className="whitespace-nowrap">หรือลากมาวางที่นี่</span></>}
                  </span>
                  <span className="text-ink-soft">PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์</span>
                  {!busy && <span aria-hidden="true" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary">เลือกไฟล์</span>}
                  <input ref={fileField} id="verify-file" type="file" multiple disabled={busy} aria-label={FILE_LABEL} className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,application/pdf,image/png,image/jpeg,image/webp,application/zip"
                    onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; pick(files) }} />
                </label>
                <p className="text-center text-ink-soft">ไฟล์ไม่ถูกส่งออกจากเครื่องของคุณ</p>
              </>
            ) : (
              <form onSubmit={submitCode} className="flex flex-col gap-4">
                <TextField label="รหัสตรวจสอบเกียรติบัตร" hint="รหัสหรือลิงก์ที่พิมพ์ใต้คิวอาร์โค้ดบนเกียรติบัตร" value={code} disabled={busy}
                  onChange={(e) => { setCode(e.target.value); setError(null) }} />
                <Button type="submit" loading={busy} className="w-full sm:w-auto sm:self-start">ตรวจสอบเกียรติบัตร</Button>
              </form>
            )}
            {/* Only once someone starts: visitors who just open the home page do not load Cloudflare's script. */}
            {(job !== null || mode === 'code') && <CaptchaWidget key={widget} />}
            {busy && (
              <p role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center font-medium">
                {step === CAPTCHA_WAIT ? <span aria-hidden="true" className="spinner" /> : <Chain />}
                <span key={step} className="animate-veil">{step}</span>
              </p>
            )}
            <FormError code={error} />
            {error && job && !WRONG_INPUT.test(error) && <Button data-retry="" variant="secondary" onClick={() => void start(job)} className="self-center">ลองอีกครั้ง</Button>}
          </div>
          {/* After the box, so the keyboard reaches the file field first. */}
          {art && <div {...drop} className="relative hidden self-stretch min-[85rem]:col-start-1 min-[85rem]:row-span-2 min-[85rem]:row-start-1 min-[85rem]:block print:hidden">{art({ takesFiles, busy })}</div>}
        </div>
      </section>
      {children}
    </>
  )
}
