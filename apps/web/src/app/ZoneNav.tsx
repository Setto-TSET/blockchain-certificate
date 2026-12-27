import { Fragment, lazy, Suspense, useEffect } from 'react'
import { Link, NavLink, useLocation, useParams } from 'react-router-dom'
import { initialOf } from '../components/ProfileCover'
import { BrandMark } from '../components/BrandMark'
import { IdleCountdown } from '../features/auth/idle'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../lib/labels'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, visibleNav, type NavItem } from './nav'
import { NavIcon } from './navIcons'

// Its own piece: the public pages carry this menu too, and need nothing of the staff pages.
// The number is optional: a piece that cannot be loaded must not take the page down with it.
const WaitingCount = lazy(() => import('../features/admin/WaitingCount').catch(() => ({ default: () => null })))

export type Zone = 'me' | 'institution' | 'admin'
const NAV = { me: ME_NAV, institution: INSTITUTION_NAV, admin: ADMIN_NAV }

/** Menu items, title and home link of a zone; shared by the drawer and the breadcrumbs in ZoneLayout. */
export function useZone(zone: Zone) {
  const { profile, memberships } = useAuth()
  const { instId } = useParams()
  const membership = zone === 'institution' ? memberships.find((m) => m.institution_id === instId) : undefined
  const items = profile ? visibleNav(NAV[zone], profile.role, membership?.member_role) : []
  const base = zone === 'institution' ? `/institution/${instId}` : `/${zone}`
  // D-062: a signed-in person's "หน้าหลัก" is the public home page itself.
  const hrefOf = (item: NavItem) => item.href ?? (zone === 'me' && item.path === 'dashboard' ? '/' : `${base}/${item.path}`)
  // None for the personal zone: its home is หน้าหลัก, and the folder is one of its pages.
  const title = zone === 'admin' ? 'ระบบเจ้าหน้าที่' : membership?.institution_name ?? ''
  const roleLabel = membership ? MEMBER_ROLE_LABEL[membership.member_role] : profile ? USER_ROLE_LABEL[profile.role] : ''
  return { items, hrefOf, home: hrefOf({ path: 'dashboard', label: '' }), title, roleLabel }
}

/**
 * The signed-in menu as an off-canvas drawer on every screen size (D-062): hidden until the ☰ button opens it,
 * closed by the veil, Esc, or moving to another page.
 */
export function ZoneNav({ zone, open, onClose }: { zone: Zone; open: boolean; onClose: () => void }) {
  const { profile, memberships } = useAuth()
  const { pathname } = useLocation()
  const { items, hrefOf, title, roleLabel } = useZone(zone)

  useEffect(() => { onClose() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!profile) return null

  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  const staffOf = memberships.filter((m) => m.member_role !== 'member')
  const joined = memberships.filter((m) => m.member_role === 'member')
  const groups = [...new Set(items.map((i) => i.group))].map((heading) => ({ heading, label: heading ?? 'เมนูหลัก', list: items.filter((i) => i.group === heading) }))

  return (
    <>
      {open && <button type="button" aria-label="ปิดเมนู" className="animate-veil fixed inset-0 z-30 bg-veil" onClick={onClose} />}
      {/* inert while closed: off-screen links must not take keyboard focus. */}
      <aside id="zone-nav" aria-label="แถบเมนู" inert={!open}
        className={`on-dark fixed inset-y-0 left-0 z-40 flex w-[19.5rem] max-w-[85vw] flex-col gap-4 overflow-y-auto overflow-x-hidden overscroll-contain rounded-r-[2rem] bg-deep p-4 text-on-dark transition-transform duration-300 ease-[var(--ease-out)] ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <Link to="/" className="flex min-h-12 items-center gap-2 px-2 font-serif text-3xl italic" aria-label="CertChain หน้าแรก">
          <BrandMark className="size-8 shrink-0" /><span>CertChain</span>
        </Link>
        {title && <p className="rounded-md bg-on-dark/10 px-3 py-2 font-display leading-snug">{title}</p>}

        {groups.map((g) => (
          <Fragment key={g.label}>
          <nav aria-label={g.label} className="flex w-full flex-col gap-1">
            {g.heading && <p className="mt-2 px-3 text-on-dark/60">{g.heading}</p>}
            <ul className="flex flex-col gap-1">
              {g.list.map((item) => (
                <li key={item.path}>
                  <NavLink to={hrefOf(item)} end viewTransition
                    className={({ isActive }) => `relative flex min-h-12 items-center gap-3 rounded-2xl px-3 leading-snug transition-[color,background-color,transform] duration-200 active:scale-[0.98] ${isActive ? 'font-medium text-ink' : 'text-on-dark/75 hover:bg-on-dark/10 hover:text-on-dark'}`}>
                    {({ isActive }) => (
                      <>
                        {/* The pill is its own element so it can glide between items (view-transition-name). */}
                        {isActive && <span aria-hidden="true" className="absolute inset-0 rounded-2xl bg-brand [view-transition-name:nav-pill]" />}
                        <span className="relative"><NavIcon zone={zone} path={item.path} /></span>
                        <span className="relative whitespace-nowrap">{item.label}</span>
                        {zone === 'admin' && item.path === 'requests' && open && <Suspense fallback={null}><WaitingCount /></Suspense>}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          {/* D-074: institution staff reach their institution's overview from the home page too. */}
          {zone === 'me' && !g.heading && staffOf.length > 0 && (
            <nav aria-label="ภาพรวมสถาบัน" className="flex flex-col gap-1">
              {staffOf.map((m) => (
                <Link key={m.institution_id} to={`/institution/${m.institution_id}/dashboard`}
                  className="flex min-h-12 items-center gap-3 rounded-2xl px-3 leading-snug text-on-dark/75 transition-colors duration-200 hover:bg-on-dark/10 hover:text-on-dark">
                  <NavIcon zone="institution" path="dashboard" />
                  <span className="min-w-0"><span className="block">ภาพรวม</span><span className="block truncate text-on-dark/60">{m.institution_name}</span></span>
                </Link>
              ))}
            </nav>
          )}
          </Fragment>
        ))}

        {zone === 'me' && joined.length > 0 && (
          <nav aria-label="สถาบันของฉัน" className="flex flex-col gap-1">
            <p className="mt-2 px-3 text-on-dark/60">สถาบันของฉัน</p>
            {joined.map((m) => (
              <Link key={m.institution_id} to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-2xl px-3 text-on-dark/75 hover:bg-on-dark/10 hover:text-on-dark">{m.institution_name}</Link>
            ))}
          </nav>
        )}

        <div className="mt-auto"><IdleCountdown /></div>
        <div className="flex items-center gap-3 rounded-2xl bg-on-dark/10 p-2">
          {profile.avatar_url
            ? <img src={profile.avatar_url} alt="" className="size-10 shrink-0 rounded-full border border-on-dark/40 object-cover" />
            : <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-display text-ink">{initialOf(name)}</span>}
          <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block truncate text-on-dark/70">{roleLabel}</span></span>
        </div>
      </aside>
    </>
  )
}

/** ☰ button that opens the drawer; same look in the signed-in top bar and the public header. */
export function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-controls="zone-nav" aria-expanded={open} aria-label={open ? 'ปิดเมนู' : 'เปิดเมนู'} onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-field transition-colors duration-150 hover:bg-brand">
      <svg aria-hidden="true" className="burger" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
      </svg>
    </button>
  )
}
