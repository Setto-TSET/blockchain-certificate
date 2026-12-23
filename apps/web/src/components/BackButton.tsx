import { useLocation, useNavigate } from 'react-router-dom'

/**
 * "← ย้อนกลับ" on every page except the home page. Sits in the page flow under the header (D-063): the floating
 * corner button it replaces covered page text on phones and card corners on /search (UX review 2026-12-11 #8).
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
      className="inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-2 font-medium text-ink-soft transition-colors duration-150 hover:text-ink hover:underline print:hidden"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>
      ย้อนกลับ
    </button>
  )
}
