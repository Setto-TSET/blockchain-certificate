import { usePageTitle } from '../../lib/usePageTitle'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { BrandMark } from '../../components/BrandMark'

// The page under the popup is decoration only; unit tests skip it (it needs live queries).
const Backdrop = import.meta.env.MODE === 'test'
  ? null
  : lazy(() => import('../public/HomePage').then((m) => ({ default: m.HomePage })))

/** Organic blob (Shoppe "Create Account", D-064). Decoration only. */
const BLOB = 'M44.7,-58.3C56.6,-47.6,64,-31.8,67.5,-15C71,1.8,70.5,19.6,62.4,33.2C54.2,46.8,38.4,56.2,21.4,62.6C4.4,69,-13.8,72.4,-30.2,66.8C-46.6,61.3,-61.2,46.8,-68.4,29.4C-75.6,12,-75.4,-8.3,-67.6,-24.6C-59.8,-40.9,-44.4,-53.1,-28.6,-62.8C-12.8,-72.5,3.4,-79.6,18.6,-76.4C33.8,-73.2,32.8,-69,44.7,-58.3Z'

/**
 * Sign-in as a popup over the home page (replaces the full login page).
 * The route stays /login, /login/otp or /admin/login so guards, redirects and email links keep working;
 * the page underneath is inert. Native <dialog>: focus trap and Esc come from the browser.
 * Shoppe layout (D-064): one narrow column, lime blobs behind it; fields and buttons are pills (index.css .auth-card).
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
        className="auth-pop auth-card isolate m-auto w-[min(28rem,calc(100%-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-clip rounded-lg bg-paper p-0 text-ink shadow-card backdrop:bg-ink/55"
      >
        {/* The dialog is the rounded frame and clips everything; only the inner column scrolls, so the scrollbar
            stays inside the rounded corners and the blobs run to the frame's edge behind it. */}
        <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -top-20 -right-24 -z-10 w-64 fill-brand">
          <path d={BLOB} transform="translate(100 100)" />
        </svg>
        <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-20 -left-20 -z-10 w-48 fill-surface">
          <path d={BLOB} transform="translate(100 100) rotate(140)" />
        </svg>
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--ink)_transparent]">
          <div className="auth-stagger flex flex-col gap-5 p-6 pb-8 sm:p-10">
            <p className="inline-flex items-center gap-2 font-display text-2xl font-bold">
              <BrandMark />CertChain
            </p>
            <div className="flex flex-col gap-2">
              <h1 id="auth-title" className="text-[2.5rem] md:text-[3rem]">{title}</h1>
              {lead && <p className="text-ink-soft">{lead}</p>}
              {aside}
            </div>
            <div className="flex flex-col gap-4">
              {children}
              <CaptchaWidget />
              <button type="button" onClick={close} className="min-h-11 self-center px-4 font-medium underline">ยกเลิก</button>
            </div>
          </div>
        </div>
        {/* Outside the scroller: stays at the top corner while the form scrolls; last in tab order. */}
        <button
          type="button"
          onClick={close}
          aria-label="ปิด"
          className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full border border-ink bg-paper transition-colors duration-150 hover:bg-brand"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
        </button>
      </dialog>
    </>
  )
}
