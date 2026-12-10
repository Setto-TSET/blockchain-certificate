import { PageLoading } from '../components/TopProgress'
import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { ProfileMenu } from '../components/ProfileMenu'
import { initialOf } from '../components/ProfileCover'
import { BrandMark } from '../features/public/directory'
import { IdleCountdown, IdleWatcher } from '../features/auth/idle'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../lib/labels'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, visibleNav } from './nav'
import { NavIcon } from './navIcons'

type Zone = 'me' | 'institution' | 'admin'
const NAV = { me: ME_NAV, institution: INSTITUTION_NAV, admin: ADMIN_NAV }
const KEY = 'certchain-sidebar-collapsed'
const readCollapsed = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/**
 * Signed-in shell (file-manager layout from the reference design + the collapsible icon sidebar from the Figma kit):
 * dark sidebar that folds to an icon rail, a top bar with search and the account button, breadcrumbs, then the page.
 */
export function ZoneLayout({ zone }: { zone: Zone }) {
  const { profile, memberships } = useAuth()
  const { instId } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawer, setDrawer] = useState(false)
  const [q, setQ] = useState('')
  useEffect(() => setDrawer(false), [pathname])
  // Esc closes the phone menu, like every other overlay (D-061 R6 a11y pass).
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])
  useEffect(() => { try { localStorage.setItem(KEY, collapsed ? '1' : '0') } catch { /* private mode */ } }, [collapsed])
  if (!profile) return null

  const membership = zone === 'institution' ? memberships.find((m) => m.institution_id === instId) : undefined
  const items = visibleNav(NAV[zone], profile.role, membership?.member_role)
  const title = zone === 'admin' ? 'ระบบเจ้าหน้าที่' : zone === 'institution' ? membership?.institution_name ?? '' : 'แฟ้มสะสมผลงานของฉัน'
  const roleLabel = membership ? MEMBER_ROLE_LABEL[membership.member_role] : USER_ROLE_LABEL[profile.role]
  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  const current = items.find((i) => pathname.split('/').includes(i.path))
  const home = zone === 'institution' ? `/institution/${instId}/dashboard` : `/${zone}/dashboard`
  const rail = collapsed && !drawer // icon-only on desktop; the mobile drawer always shows labels

  const search = (e: FormEvent) => { e.preventDefault(); navigate(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }
  const groups = [{ label: 'เมนูหลัก', list: items.filter((i) => !i.extra) }, { label: 'เมนูเพิ่มเติม', list: items.filter((i) => i.extra) }].filter((g) => g.list.length > 0)

  return (
    <div className="min-h-[calc(100dvh-var(--demo-h))] bg-surface md:flex">
      <IdleWatcher />
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      {drawer && <button type="button" aria-label="ปิดเมนู" className="animate-veil fixed inset-0 z-30 bg-ink/50 md:hidden" onClick={() => setDrawer(false)} />}

      <aside id="zone-nav" aria-label="แถบเมนู"
        className={`on-dark fixed inset-y-0 left-0 z-40 flex flex-col gap-4 overflow-y-auto overflow-x-hidden bg-ink p-4 text-on-dark transition-[transform,width] duration-300 ease-[var(--ease-out)] md:sticky md:top-0 md:z-auto md:h-[calc(100dvh-var(--demo-h))] md:translate-x-0 md:rounded-r-[2rem] ${drawer ? 'translate-x-0' : '-translate-x-full'} ${rail ? 'w-[5.5rem] items-center' : 'w-[17rem]'}`}>
        <Link to="/" className={`flex min-h-12 items-center gap-2 font-display text-xl font-bold ${rail ? 'justify-center' : 'px-2'}`} aria-label="CertChain หน้าแรก">
          <BrandMark className="size-8 shrink-0" /><span className={`whitespace-nowrap transition-[opacity,max-width] duration-300 ease-[var(--ease-out)] ${rail ? 'max-w-0 opacity-0' : 'max-w-40 opacity-100'}`}>CertChain</span>
        </Link>
        {!rail && <p className="rounded-md bg-on-dark/10 px-3 py-2 font-display leading-snug">{title}</p>}

        {groups.map((g) => (
          <nav key={g.label} aria-label={g.label} className="flex w-full flex-col gap-1">
            {g.label === 'เมนูเพิ่มเติม' && (rail ? <hr className="my-2 border-on-dark/20" /> : <p className="mt-2 px-3 text-on-dark/60">เมนูเพิ่มเติม</p>)}
            <ul className="flex flex-col gap-1">
              {g.list.map((item) => (
                <li key={item.path}>
                  <NavLink to={item.path} title={rail ? item.label : undefined} viewTransition
                    className={({ isActive }) => `relative flex min-h-12 items-center gap-3 rounded-2xl px-3 leading-snug transition-[color,background-color,transform] duration-200 active:scale-[0.98] ${rail ? 'justify-center' : ''} ${isActive ? 'font-medium text-ink' : 'text-on-dark/75 hover:bg-on-dark/10 hover:text-on-dark'}`}>
                    {({ isActive }) => (
                      <>
                        {/* The pill is its own element so it can glide between items (view-transition-name). */}
                        {isActive && <span aria-hidden="true" className="absolute inset-0 rounded-2xl bg-brand [view-transition-name:nav-pill]" />}
                        <span className="relative"><NavIcon zone={zone} path={item.path} /></span>
                        <span className={`relative overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ease-[var(--ease-out)] ${rail ? 'max-w-0 opacity-0' : 'max-w-52 opacity-100 [text-wrap:pretty] md:whitespace-normal'}`}>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {zone === 'me' && memberships.length > 0 && !rail && (
          <nav aria-label="สถาบันของฉัน" className="flex flex-col gap-1">
            <p className="mt-2 px-3 text-on-dark/60">สถาบันของฉัน</p>
            {memberships.map((m) => (
              <Link key={m.institution_id} to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-2xl px-3 text-on-dark/75 hover:bg-on-dark/10 hover:text-on-dark">{m.institution_name}</Link>
            ))}
          </nav>
        )}
        {zone === 'institution' && !rail && <Link to="/me/dashboard" className="px-3 text-on-dark/75 underline hover:text-on-dark">กลับไปแฟ้มสะสมผลงานของฉัน</Link>}

        <div className="mt-auto" title={rail ? 'ออกจากระบบอัตโนมัติเมื่อไม่ใช้งานครบ 15 นาที' : undefined}><IdleCountdown compact={rail} /></div>
        <div className={`flex items-center gap-3 rounded-2xl bg-on-dark/10 p-2 ${rail ? 'justify-center' : ''}`} title={rail ? `${name} · ${roleLabel}` : undefined}>
          {profile.avatar_url
            ? <img src={profile.avatar_url} alt="" className="size-10 shrink-0 rounded-full border border-on-dark/40 object-cover" />
            : <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-display text-ink">{initialOf(name)}</span>}
          {!rail && <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block truncate text-on-dark/60">{roleLabel}</span></span>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-[var(--demo-h)] z-20 flex items-center gap-3 border-b border-ink/10 bg-paper px-4 py-3 md:top-0 md:px-8">
          <button type="button" aria-controls="zone-nav"
            aria-label={drawer ? 'ปิดเมนู' : collapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'} aria-expanded={drawer || !collapsed}
            onClick={() => (window.matchMedia('(min-width: 768px)').matches ? setCollapsed((v) => !v) : setDrawer((v) => !v))}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-ink transition-colors duration-150 hover:bg-brand">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {collapsed ? <path d="M4 6h16M4 12h16M4 18h16" /> : <path d="M4 6h16M4 12h10M4 18h13" />}
            </svg>
          </button>
          <form role="search" onSubmit={search} className="relative min-w-0 max-w-xl flex-1">
            <label htmlFor="zone-q" className="sr-only">ค้นหาแฟ้มสะสมผลงานและสถาบัน</label>
            <svg aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input id="zone-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาแฟ้มสะสมผลงาน สถาบัน…"
              className="min-h-11 w-full rounded-full border border-ink/25 bg-surface pl-11 pr-4 text-base focus:border-ink" />
          </form>
          <div className="ml-auto"><ProfileMenu /></div>
        </header>

        <main id="main" className="min-w-0 flex-1 p-4 pb-24 md:p-8 md:pb-24">
          <nav aria-label="ตำแหน่งหน้า" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <BackButton fallback={home} />
            <ol className="flex flex-wrap items-center gap-2 text-ink-soft">
              <li><Link to={home} className="hover:text-ink hover:underline">{title || 'หน้าหลัก'}</Link></li>
              {current && current.path !== 'dashboard' && <li aria-current="page" className="before:mr-2 before:content-['/'] text-ink">{current.label}</li>}
            </ol>
          </nav>
          <div key={pathname} className="animate-enter">
            {/* Staff and institution pages are lazy chunks (router.tsx). */}
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
