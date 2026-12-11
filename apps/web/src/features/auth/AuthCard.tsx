import { usePageTitle } from '../../lib/usePageTitle'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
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
export function AuthCard({ title, lead, aside, children }: { title: string; lead?: string; aside?: ReactNode; children: ReactNode }) {
  usePageTitle(title)
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const d = ref.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '') // jsdom
  }, [])

  const [closing, setClosing] = useState(false)
  // Play the exit (index.css .auth-pop) before leaving; the timer is the fallback when no animation runs.
  const close = () => {
    if (closing) return
    setClosing(true)
    window.setTimeout(() => navigate('/', { replace: true }), 190)
  }

  return (
    <>
      {Backdrop && <div inert aria-hidden="true"><Suspense fallback={null}><Backdrop still /></Suspense></div>}
      <dialog
        ref={ref}
        aria-labelledby="auth-title"
        data-closing={closing || undefined}
        onCancel={(e) => { e.preventDefault(); close() }}
        className="auth-pop m-auto w-[min(64rem,calc(100%-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-auto rounded-lg md:overflow-hidden bg-paper p-0 text-ink shadow-card backdrop:bg-ink/55"
      >
        {/* Form ~62%, picture ~38%: the five-field sign-up form needed the room more than the picture (review #15). */}
        <div className="grid md:grid-cols-[1.6fr_1fr]">
          <div className="auth-stagger relative flex flex-col justify-[safe_center] gap-5 p-6 pb-8 sm:p-10 md:max-h-[calc(100dvh-1.5rem)] md:overflow-y-auto md:scroll-pb-24 md:px-12 md:py-9">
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
              {aside}
            </div>
            <div className="flex flex-col gap-4">
              {children}
              <CaptchaWidget />
            </div>
          </div>

          <div className="auth-art relative hidden p-3 md:sticky md:top-0 md:block md:h-[min(780px,calc(100dvh-1.5rem))] md:self-start">
            <img
              src={illustration}
              alt=""
              width={1024}
              height={1280}
              decoding="async"
              fetchPriority="high"
              className="h-full w-full rounded-[calc(var(--r-lg)-12px)] border border-ink object-cover object-[40%_45%]"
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
