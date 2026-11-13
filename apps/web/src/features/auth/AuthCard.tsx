import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import illustration from '../../assets/auth-illustration.jpg'
import { CaptchaWidget } from '../../components/Turnstile'
import { BrandMark } from '../public/directory'

// The page under the popup is decoration only; unit tests skip it (it needs live queries).
const Backdrop = import.meta.env.MODE === 'test'
  ? null
  : lazy(() => import('../public/HomePage').then((m) => ({ default: m.HomePage })))

/**
 * Sign-in as a popup over the home page (replaces the full login page).
 * The route stays /login, /login/otp or /admin/login so guards, redirects and email links keep working;
 * the page underneath is inert. Native <dialog>: focus trap and Esc come from the browser.
 */
export function AuthCard({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const d = ref.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '') // jsdom
  }, [])

  const close = () => navigate('/', { replace: true })

  return (
    <>
      {Backdrop && <div inert aria-hidden="true"><Suspense fallback={null}><Backdrop /></Suspense></div>}
      <dialog
        ref={ref}
        aria-labelledby="auth-title"
        onCancel={(e) => { e.preventDefault(); close() }}
        className="m-auto w-[min(64rem,calc(100%-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-auto rounded-lg bg-paper p-0 text-ink shadow-card backdrop:bg-ink/55 backdrop:backdrop-blur-[2px]"
      >
        <div className="grid md:grid-cols-[1fr_1.05fr]">
          <div className="relative flex flex-col gap-6 p-6 sm:p-10 md:p-12">
            <button
              type="button"
              onClick={close}
              aria-label="ปิด"
              className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-md border border-ink transition-colors duration-150 hover:bg-brand md:hidden"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
            </button>
            <p className="inline-flex items-center gap-2 font-display text-2xl font-bold">
              <BrandMark />CertChain
            </p>
            <div className="flex flex-col gap-2">
              <h1 id="auth-title" className="text-[2rem] md:text-[2.5rem]">{title}</h1>
              {lead && <p className="text-ink-soft">{lead}</p>}
            </div>
            <div className="flex flex-col gap-4">
              {children}
              <CaptchaWidget />
            </div>
          </div>

          <div className="relative hidden p-3 md:sticky md:top-0 md:block md:self-start">
            <img
              src={illustration}
              alt=""
              width={972}
              height={941}
              className="h-full max-h-[640px] w-full rounded-[calc(var(--r-lg)-12px)] border border-ink object-cover object-[60%_50%]"
            />
            <button
              type="button"
              onClick={close}
              aria-label="ปิด"
              className="absolute top-6 right-6 inline-flex size-11 items-center justify-center rounded-md border border-ink bg-paper transition-colors duration-150 hover:bg-brand"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
