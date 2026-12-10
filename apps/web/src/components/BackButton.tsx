import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * "ย้อนกลับ" on every page except the home page, floating at the bottom-right corner (user request, 2026-11-27).
 * Goes back in history when the visitor came from inside the app; otherwise (opened from a QR code,
 * a shared link or a new tab) goes to `fallback` so the button never leaves the site.
 */
export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Step aside while the page footer is on screen so its links stay clickable (design audit, 2026-12-10).
  const [footerShown, setFooterShown] = useState(false)
  useEffect(() => {
    // The footer can mount after this effect (lazy routes), so look it up on every scroll instead of once.
    const check = () => {
      const top = document.querySelector('footer')?.getBoundingClientRect().top
      setFooterShown(top !== undefined && top < window.innerHeight)
    }
    check()
    // Page height changes when the lazy page (and its footer) arrives: catches short pages that never scroll.
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(check)
    ro?.observe(document.body)
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      ro?.disconnect()
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [pathname])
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
      aria-label="ย้อนกลับ"
      className={`animate-toast fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-30 inline-flex size-12 items-center justify-center gap-2 rounded-full border border-ink bg-ink font-medium text-on-dark shadow-card transition-[transform,background-color,opacity,visibility] duration-150 hover:-translate-y-0.5 hover:bg-ink-soft active:translate-y-0 md:right-8 md:h-12 md:w-auto md:px-5 ${footerShown ? 'invisible translate-y-4 opacity-0' : 'opacity-100'}`}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>
      {/* Phones: a round icon button so it covers less of the page; the word returns on wider screens. */}
      <span className="sr-only md:not-sr-only">ย้อนกลับ</span>
    </button>
  )
}
