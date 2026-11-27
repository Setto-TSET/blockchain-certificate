import { useLocation, useNavigate } from 'react-router-dom'

/**
 * "ย้อนกลับ" on every page except the home page, floating at the bottom-right corner (user request, 2026-11-27).
 * Goes back in history when the visitor came from inside the app; otherwise (opened from a QR code,
 * a shared link or a new tab) goes to `fallback` so the button never leaves the site.
 */
export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Home has nothing behind it; sign-in routes are a popup over home and close with their own button.
  if (pathname === '/' || pathname.startsWith('/login') || pathname === '/admin/login' || pathname === '/register') return null

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 z-30 inline-flex min-h-12 items-center gap-2 rounded-full border border-ink bg-ink px-5 font-medium text-on-dark shadow-card transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-ink-soft md:right-8"
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>
      ย้อนกลับ
    </button>
  )
}
