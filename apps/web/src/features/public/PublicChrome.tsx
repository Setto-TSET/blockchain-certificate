import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { MenuButton, ZoneNav } from '../../app/ZoneNav'
import { BrandMark } from '../../components/BrandMark'
import { ProfileMenu } from '../../components/ProfileMenu'
import { KeepWords } from '../../components/ui/KeepWords'
import { setTheme, useShownTheme } from '../../lib/theme'
import { IdleWatcher } from '../auth/idle'
import { isStaff, needsOtp } from '../auth/session'
import { AuthContext } from '../auth/useAuth'
import { NotificationBell } from '../notifications/NotificationBell'

/** Width and side padding shared by the header, the pages and the footer (full width up to 1920px, D-076). */
export const PAGE = 'mx-auto w-full max-w-[1920px] px-4 md:px-10 xl:px-16'

/** Page heading of the public pages: plain bold, no slab. */
export const H1 = 'text-[1.875rem] font-semibold md:text-[2.5rem]'

/** `auto`: the account menu when signed in. `guest`: sign-in pages, always the visitor's links. `bare`: the logo only,
 *  for the second sign-in step, where a session exists but must not look signed in yet. */
export type HeaderKind = 'auto' | 'guest' | 'bare'

const link = 'inline-flex min-h-11 items-center font-medium hover:underline aria-[current=page]:underline aria-[current=page]:decoration-2'

/** For visitors. Signed in, the choice is in the profile menu, with "follow the device" as a third option. */
function ThemeSwitch() {
  const dark = useShownTheme() === 'dark'
  const slow = 'transition-[translate,opacity,fill] duration-300 ease-(--ease-out)'
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="ธีมมืด" title="ธีมมืด" onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="ml-auto grid min-h-11 shrink-0 place-items-center rounded-full">
      {/* The sun crosses the sky and becomes the moon; the clouds sink and the stars come out. */}
      <svg aria-hidden="true" viewBox="0 0 76 38" preserveAspectRatio="xMidYMid slice" className="h-7.5 w-15 rounded-full border border-field md:h-9.5 md:w-19">
        <rect width="76" height="38" className={`${slow} ${dark ? 'fill-deep' : 'fill-mint'}`} />
        <g className={`fill-on-dark ${slow} ${dark ? '' : '-translate-y-3 opacity-0'}`}>
          <path d="M14 8l1.3 3.2 3.2 1.3-3.2 1.3L14 17l-1.3-3.2-3.2-1.3 3.2-1.3zM30 5l.9 2.1L33 8l-2.1.9L30 11l-.9-2.1L27 8l2.1-.9z" />
          <circle cx="25" cy="19" r="1.3" /><circle cx="12" cy="27" r="1.1" /><circle cx="32" cy="29" r="1.6" />
        </g>
        <g className={`fill-on-dark ${slow} ${dark ? 'translate-y-7 opacity-0' : ''}`}>
          <circle cx="72" cy="22" r="9" /><circle cx="63" cy="31" r="9" /><circle cx="50" cy="35" r="8" /><circle cx="38" cy="39" r="7" /><circle cx="74" cy="34" r="8" />
        </g>
        <g className={`${slow} ${dark ? 'translate-x-9.5' : ''}`}>
          <circle cx="19" cy="19" r="14.5" className="fill-on-dark" />
          <g className={`fill-none stroke-deep stroke-[2.2] ${slow} ${dark ? 'opacity-0' : ''}`} strokeLinecap="round">
            <circle cx="19" cy="19" r="4.2" /><path d="M19 9.5v2M19 26.5v2M9.5 19h2M26.5 19h2M12.3 12.3l1.4 1.4M24.3 24.3l1.4 1.4M12.3 25.7l1.4-1.4M24.3 13.7l1.4-1.4" />
          </g>
          <g className={`fill-field ${slow} ${dark ? '' : 'opacity-0'}`}>
            <circle cx="15" cy="15" r="3.4" /><circle cx="24" cy="21" r="2.6" /><circle cx="16" cy="25.5" r="2" />
          </g>
        </g>
      </svg>
    </button>
  )
}

/** One row on a phone: the links open under the header. Remounted per address (see `key`), so it closes on navigation. */
function GuestNav() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => setOpen(false)
  // On the window, not the nav: Safari does not focus a clicked button, so the key may arrive outside the menu.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  // On a sign-in page เข้าสู่ระบบ must not forget where the visitor was going.
  const { pathname, state } = useLocation()
  const from = (state as { from?: string } | null)?.from
  const onSignIn = pathname.startsWith('/login') || pathname === '/admin/login'
  return (
    <nav aria-label="เมนูสาธารณะ" className="contents">
      <button ref={button} type="button" aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center rounded-full border border-field px-4 font-medium transition-colors duration-150 hover:bg-surface md:hidden">
        เมนู
      </button>
      <ul id="public-menu" className={`${open ? 'flex' : 'hidden'} basis-full flex-col gap-1 border-t border-rule pt-2 md:flex md:basis-auto md:flex-row md:items-center md:gap-6 md:border-0 md:pt-0`}>
        <li><NavLink to="/verify" onClick={close} className={link}>ตรวจสอบเกียรติบัตร</NavLink></li>
        <li><NavLink to="/search" onClick={close} className={link}>ค้นหา</NavLink></li>
        <li><NavLink to="/login" state={onSignIn && from ? { from } : undefined} onClick={close} className={link}>เข้าสู่ระบบ</NavLink></li>
        <li><NavLink to="/register" onClick={close} className="inline-flex min-h-11 items-center rounded-full border border-field px-5 font-medium transition-colors duration-150 hover:bg-surface md:min-h-12">ลงทะเบียน</NavLink></li>
      </ul>
    </nav>
  )
}

export function PublicHeader({ kind = 'auto' }: { kind?: HeaderKind }) {
  // Context, not useAuth(): public pages also render outside <AuthProvider> (tests, the demo build).
  const auth = useContext(AuthContext)
  const profile = auth?.profile
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  // The same rule as the guards: a session waiting for its second step is not signed in yet.
  const signedIn = auth?.profile && (auth.otpVerified || !needsOtp(auth.profile, auth.memberships))
  const member = kind === 'auto' && signedIn ? profile : null
  return (
    <>
      {/* Every public page renders this header and a <main id="main">, so the skip link lives here once. */}
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <header className="border-b border-rule bg-paper print:hidden">
        <div className={`${PAGE} flex min-h-18 flex-wrap items-center justify-between gap-x-2 gap-y-3 py-3 md:gap-x-6`}>
          <div className="flex items-center gap-3">
            {member && <MenuButton open={drawer} onClick={() => setDrawer((v) => !v)} />}
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-serif text-3xl italic"><BrandMark />CertChain</Link>
          </div>
          {member ? (
            <nav aria-label="เมนูสาธารณะ" className="relative flex items-center gap-x-2">
              {/* One line from 360px; on a narrower phone the first link may break between its two words. */}
              <Link to="/verify" className={`${link} px-2 md:px-3`}><span><KeepWords>ตรวจสอบเกียรติบัตร</KeepWords></span></Link>
              <Link to="/search" className={`${link} px-2 whitespace-nowrap md:px-3`}>ค้นหา</Link>
              <NotificationBell />
              <ProfileMenu />
            </nav>
          ) : kind !== 'bare' && <><ThemeSwitch /><GuestNav key={pathname} /></>}
        </div>
      </header>
      {profile && <IdleWatcher />}
      {member && <ZoneNav zone={isStaff(member.role) ? 'admin' : 'me'} open={drawer} onClose={closeDrawer} />}
    </>
  )
}

export function PublicFooter() {
  return (
    <footer className="on-dark bg-deep text-on-dark print:hidden">
      <div className={`${PAGE} flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5`}>
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-serif text-3xl italic"><BrandMark />CertChain</Link>
        <nav aria-label="เมนูท้ายหน้า" className="flex flex-wrap gap-x-6">
          <Link to="/privacy" className="inline-flex min-h-11 items-center underline">นโยบายความเป็นส่วนตัว</Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center underline">เงื่อนไขการใช้งาน</Link>
        </nav>
      </div>
    </footer>
  )
}
