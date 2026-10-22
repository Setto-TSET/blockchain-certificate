import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { signOut } from '../features/auth/authService'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../lib/labels'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, visibleNav } from './nav'

type Zone = 'me' | 'institution' | 'admin'
const NAV = { me: ME_NAV, institution: INSTITUTION_NAV, admin: ADMIN_NAV }

export function ZoneLayout({ zone }: { zone: Zone }) {
  const { profile, memberships } = useAuth()
  const { instId } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [busy, setBusy] = useState(false)
  // Phones: secondary items (my institutions, back link, sign out) fold away so the page starts near the top.
  // Keyed by path, so navigating closes it without an effect.
  const [moreOpenAt, setMoreOpenAt] = useState<string | null>(null)
  const moreOpen = moreOpenAt === pathname
  if (!profile) return null

  const membership = zone === 'institution' ? memberships.find((m) => m.institution_id === instId) : undefined
  const items = visibleNav(NAV[zone], profile.role, membership?.member_role)
  const title = zone === 'admin' ? 'ระบบเจ้าหน้าที่' : zone === 'institution' ? membership?.institution_name ?? '' : 'แฟ้มสะสมผลงานของฉัน'
  const roleLabel = membership ? MEMBER_ROLE_LABEL[membership.member_role] : USER_ROLE_LABEL[profile.role]

  const logout = async () => {
    setBusy(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen md:grid md:grid-cols-[260px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <aside className="flex flex-col gap-4 border-b border-rule bg-surface p-4 md:min-h-screen md:border-r md:border-b-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl">{title}</p>
            <p className="text-sm text-ink-soft">{profile.first_name} {profile.last_name} · {roleLabel}</p>
          </div>
          <Button
            variant="secondary"
            className="shrink-0 md:hidden"
            aria-expanded={moreOpen}
            aria-controls="zone-more"
            onClick={() => setMoreOpenAt(moreOpen ? null : pathname)}
          >
            เมนูเพิ่มเติม
          </Button>
        </div>
        <nav aria-label="เมนูหลัก">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap rounded-md px-3 ${isActive ? 'bg-surface-sunk font-semibold' : ''}`}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div id="zone-more" className={`${moreOpen ? 'flex' : 'hidden'} flex-col gap-4 md:flex md:flex-1`}>
        {zone === 'me' && memberships.length > 0 && (
          <nav aria-label="สถาบันของฉัน">
            <p className="text-sm font-semibold text-ink-soft">สถาบันของฉัน</p>
            <ul className="flex flex-col gap-1">
              {memberships.map((m) => (
                <li key={m.institution_id}>
                  <Link to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-md px-3">{m.institution_name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {zone === 'institution' && <Link to="/me/dashboard" className="flex min-h-11 items-center underline">กลับไปแฟ้มสะสมผลงานของฉัน</Link>}
        <Button variant="secondary" loading={busy} onClick={() => void logout()} className="md:mt-auto">ออกจากระบบ</Button>
        </div>
      </aside>
      <main id="main" className="p-4 md:p-8">
        <div key={pathname} className="animate-enter">
          <Suspense fallback={<p>กำลังโหลด…</p>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
