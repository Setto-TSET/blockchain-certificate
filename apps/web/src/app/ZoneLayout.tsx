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

/**
 * Signed-in shell: a top bar (☰, search, account button), breadcrumbs, then the page. The dark menu is an
 * off-canvas drawer on every screen size (D-062, ZoneNav), so the page uses the full width.
 */
export function ZoneLayout({ zone }: { zone: Zone }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const close = useCallback(() => setDrawer(false), [])
  const [q, setQ] = useState('')
  const { items, home, title } = useZone(zone)
  const current = items.find((i) => pathname.split('/').includes(i.path))
  const tab = useSearchParams()[0].get('tab')
  usePageTitle(current?.tabs?.[tab ?? ''] ?? current?.label ?? title)
  if (!profile) return null

  const search = (e: FormEvent) => { e.preventDefault(); navigate(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }

  return (
    <div className="min-h-[calc(100dvh-var(--demo-h))] bg-surface">
      <IdleWatcher />
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <ZoneNav zone={zone} open={drawer} onClose={close} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-[var(--demo-h)] z-20 flex items-center gap-3 border-b border-ink/10 bg-paper px-4 py-3 md:top-0 md:px-8">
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
