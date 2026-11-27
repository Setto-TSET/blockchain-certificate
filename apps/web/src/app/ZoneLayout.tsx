import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { Button } from '../components/ui/Button'
import { BrandMark } from '../features/public/directory'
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
      <aside className="flex flex-col gap-5 border-b border-ink bg-paper p-4 md:sticky md:top-0 md:h-screen md:overflow-y-auto md:border-r md:border-b-0 md:p-6">
        <Link to="/" className="inline-flex items-center gap-2 font-display text-xl font-bold"><BrandMark className="size-7" />CertChain</Link>
        <div className="rounded-md bg-surface p-3">
          <p className="font-display text-lg leading-snug">{title}</p>
          <p className="text-sm text-ink-soft">{profile.first_name} {profile.last_name} · {roleLabel}</p>
        </div>
        <nav aria-label="เมนูหลัก">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap rounded-md border px-3 py-2 leading-snug transition-colors duration-150 md:whitespace-normal ${isActive ? 'border-ink bg-brand font-medium' : 'border-transparent hover:bg-surface'}`}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {zone === 'me' && memberships.length > 0 && (
          <nav aria-label="สถาบันของฉัน">
            <p className="text-sm font-semibold text-ink-soft">สถาบันของฉัน</p>
            <ul className="flex flex-col gap-1">
              {memberships.map((m) => (
                <li key={m.institution_id}>
                  <Link to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-md px-3 transition-colors duration-150 hover:bg-surface">{m.institution_name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {zone === 'institution' && <Link to="/me/dashboard" className="underline">กลับไปแฟ้มสะสมผลงานของฉัน</Link>}
        <Button variant="secondary" loading={busy} onClick={() => void logout()} className="mt-auto">ออกจากระบบ</Button>
      </aside>
      <main id="main" className="min-w-0 p-4 md:p-10">
        <BackButton fallback={zone === 'institution' ? `/institution/${instId}/dashboard` : `/${zone}/dashboard`} className="-mx-2 mb-4" />
        <div key={pathname} className="animate-enter">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
