import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { ProfileMenu } from '../components/ProfileMenu'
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
    <div className="min-h-[calc(100dvh-var(--demo-h))] md:grid md:grid-cols-[260px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <aside className="flex flex-col gap-5 border-b border-ink bg-paper p-4 md:sticky md:top-0 md:h-[calc(100dvh-var(--demo-h))] md:overflow-y-auto md:border-r md:border-b-0 md:p-6">
        <Link to="/" className="inline-flex items-center gap-2 font-display text-xl font-bold"><BrandMark className="size-7" />CertChain</Link>
        <div className="rounded-md bg-surface p-3">
          <p className="font-display text-lg leading-snug">{title}</p>
          <p className="text-ink-soft">{profile.first_name} {profile.last_name}<br /><span className="whitespace-nowrap">{roleLabel}</span></p>
        </div>
        {[{ label: 'เมนูหลัก', list: items.filter((i) => !i.extra) }, { label: 'เมนูเพิ่มเติม', list: items.filter((i) => i.extra) }]
          .filter((g) => g.list.length > 0)
          .map((g) => (
            <nav key={g.label} aria-label={g.label} className="flex flex-col gap-2">
              {g.label === 'เมนูเพิ่มเติม' && <p className="px-3 font-medium text-ink-soft">เมนูเพิ่มเติม</p>}
              <ul className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap">
                {g.list.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap rounded-md border px-3 py-2 leading-snug transition-colors duration-150 md:whitespace-normal [text-wrap:pretty] ${isActive ? 'border-ink bg-brand font-medium' : 'border-transparent hover:bg-surface'}`}
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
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
        {zone === 'institution' && <Link to="/me/dashboard" className="underline [text-wrap:pretty]">กลับไปแฟ้มสะสมผลงานของฉัน</Link>}
        <Button variant="secondary" loading={busy} onClick={() => void logout()} className="min-h-11 self-start px-4 md:mt-auto md:min-h-12 md:self-stretch">ออกจากระบบ</Button>
      </aside>
      <main id="main" className="min-w-0 p-4 md:p-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <BackButton fallback={zone === 'institution' ? `/institution/${instId}/dashboard` : `/${zone}/dashboard`} className="-mx-2" />
          <div className="ml-auto"><ProfileMenu /></div>
        </div>
        <div key={pathname} className="animate-enter">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
