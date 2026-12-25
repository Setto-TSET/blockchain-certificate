import { usePageTitle } from '../lib/usePageTitle'
import { PageLoading } from '../components/TopProgress'
import { Suspense, useCallback, useState, type FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { ProfileMenu } from '../components/ProfileMenu'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { IdleWatcher } from '../features/auth/idle'
import { useAuth } from '../features/auth/useAuth'
import { MenuButton, useZone, ZoneNav, type Zone } from './ZoneNav'
import { BrandMark } from '../components/BrandMark'
import { ZoneTabs } from './ZoneTabs'

/**
 * Signed-in shell of me and admin: a top bar (☰, search, account button), breadcrumbs, then the page. The dark menu is an
 * off-canvas drawer on every screen size (D-062, ZoneNav), so the page uses the full width. An institution has its own shell below.
 */
export function ZoneLayout({ zone }: { zone: Zone }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const close = useCallback(() => setDrawer(false), [])
  const [q, setQ] = useState('')
  const { items, hrefOf, home, title } = useZone(zone)
  const current = items.find((i) => pathname.split('/').includes(i.path))
  const tab = useSearchParams()[0].get('tab')
  const issuing = pathname.endsWith('/certificates/issue') // a page of its own under เกียรติบัตร
  usePageTitle(issuing ? 'ออกเกียรติบัตร' : current?.tabs?.[tab ?? ''] ?? current?.title ?? current?.label ?? title)
  if (!profile) return null
  if (zone === 'institution') return <InstitutionShell items={items} hrefOf={hrefOf} title={title} issuing={issuing} />

  const search = (e: FormEvent) => { e.preventDefault(); navigate(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }

  return (
    <div className="min-h-[calc(100dvh-var(--demo-h))] bg-surface">
      <IdleWatcher />
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <ZoneNav zone={zone} open={drawer} onClose={close} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header data-sticky-header className="sticky top-[var(--demo-h)] z-20 flex items-center gap-3 border-b border-ink/10 bg-paper px-4 py-3 md:top-0 md:px-8">
          <MenuButton open={drawer} onClick={() => setDrawer((v) => !v)} />
          <form role="search" onSubmit={search} className="relative min-w-0 max-w-xl flex-1">
            <label htmlFor="zone-q" className="sr-only">ค้นหาแฟ้มสะสมผลงานและสถาบัน</label>
            <svg aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input id="zone-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาแฟ้มสะสมผลงาน สถาบัน…"
              className="min-h-11 w-full rounded-full border border-ink/25 bg-surface pl-11 pr-4 text-base focus:border-ink" />
          </form>
          <div className="relative ml-auto flex items-center gap-2"><NotificationBell /><ProfileMenu /></div>
        </header>

        <main id="main" className="min-w-0 flex-1 p-4 pb-24 md:p-8 md:pb-24">
          <nav aria-label="ตำแหน่งหน้า" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <BackButton fallback={home} />
            <ol className="flex flex-wrap items-center gap-2 text-ink-soft">
              <li className={current && current.path !== 'dashboard' ? "flex items-center after:ml-2 after:content-['/']" : undefined}><Link to={home} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{title || 'หน้าหลัก'}</Link></li>
              {current && current.path !== 'dashboard' && <li aria-current="page" className="text-ink">{current.label}</li>}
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

/** D-085: the institution has its menu in view on every page, so no drawer and no breadcrumbs. */
function InstitutionShell({ items, hrefOf, title, issuing }: Pick<ReturnType<typeof useZone>, 'items' | 'hrefOf' | 'title'> & { issuing: boolean }) {
  const { pathname } = useLocation()
  const tab = useSearchParams()[0].get('tab')
  // Below xl the header has no room for the name. ภาพรวม and ข้อมูลสถาบัน lead with it themselves.
  const leads = pathname.endsWith('/dashboard') || (pathname.endsWith('/info') && tab !== 'templates')
  return (
    <div className="min-h-[calc(100dvh-var(--demo-h))] bg-surface">
      <IdleWatcher />
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <header data-sticky-header className="sticky top-[var(--demo-h)] z-20 flex items-center gap-x-2 border-b border-rule bg-paper px-4 py-2 md:top-0 md:px-8 lg:gap-x-4 print:hidden">
        <Link to="/" aria-label="CertChain หน้าแรก" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 font-serif text-3xl italic">
          <BrandMark className="size-8 shrink-0" /><span className="hidden min-[23rem]:inline md:hidden lg:inline">CertChain</span>
        </Link>
        <p className="hidden max-w-56 truncate text-ink-soft xl:block" title={title}>{title}</p>
        <ZoneTabs items={items} hrefOf={hrefOf} place="top" />
        <div className="relative ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <Link to="/search" aria-label="ค้นหาแฟ้มสะสมผลงานและสถาบัน" className="grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-surface">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </Link>
          <NotificationBell /><ProfileMenu />
        </div>
      </header>
      <main id="main" className="mx-auto min-w-0 max-w-[90rem] p-4 pb-28 md:p-8">
        {!leads && title && <p className="mb-3 truncate text-ink-soft xl:hidden" title={title}>{title}</p>}
        {issuing && <div className="mb-5"><BackButton fallback={hrefOf({ path: 'certificates', label: '' })} /></div>}
        <div key={pathname} className="animate-enter"><Suspense fallback={<PageLoading />}><Outlet /></Suspense></div>
      </main>
      <ZoneTabs items={items} hrefOf={hrefOf} place="bottom" />
    </div>
  )
}
