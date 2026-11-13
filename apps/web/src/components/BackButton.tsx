import { useLocation, useNavigate } from 'react-router-dom'

/**
 * "ย้อนกลับ" on every page except the home page.
 * Goes back in history when the visitor came from inside the app; otherwise (opened from a QR code,
 * a shared link or a new tab) goes to `fallback` so the button never leaves the site.
 */
export function BackButton({ fallback = '/', className = '' }: { fallback?: string; className?: string }) {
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
      className={`inline-flex min-h-11 items-center gap-2 self-start rounded-md px-2 font-medium text-ink underline-offset-4 transition-colors duration-150 hover:underline ${className}`}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>
      ย้อนกลับ
    </button>
  )
}
