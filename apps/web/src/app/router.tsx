import type { ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { StatusPage } from '../components/StatusPage'
import { RequireMemberRole, RequireRole, RequireSession } from '../features/auth/guards'
import { LoginOtpPage } from '../features/auth/LoginOtpPage'
import { LoginPage } from '../features/auth/LoginPage'
import type { MemberRole, UserRole } from '../features/auth/session'
import { RegisterPage } from '../features/auth/register/RegisterPage'
import { HomePage } from '../features/public/HomePage'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, type NavItem } from './nav'
import { ZoneLayout } from './ZoneLayout'

const ME_ROLES: UserRole[] = ['learner', 'educator', 'institution_admin']
const STAFF: UserRole[] = ['platform_admin', 'super_admin']
const ANY_MEMBER: MemberRole[] = ['owner', 'admin', 'issuer', 'member']

function zoneChildren(nav: NavItem[], wrap: (item: NavItem, page: ReactNode) => ReactNode): RouteObject[] {
  return [
    { index: true, element: <Navigate to="dashboard" replace /> },
    ...nav.map((item) => ({ path: item.path, element: wrap(item, <PlaceholderPage title={item.label} />) })),
  ]
}

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/privacy', element: <PlaceholderPage title="นโยบายความเป็นส่วนตัว" backTo="/" /> },
  { path: '/terms', element: <PlaceholderPage title="เงื่อนไขการใช้งาน" backTo="/" /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/login/otp', element: <RequireSession><LoginOtpPage /></RequireSession> },
  { path: '/admin/login', element: <LoginPage variant="admin" /> },
  {
    path: '/me',
    element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
    children: zoneChildren(ME_NAV, (_item, page) => page),
  },
  {
    path: '/institution/:instId',
    element: (
      <RequireRole roles={ME_ROLES}>
        <RequireMemberRole roles={ANY_MEMBER}><ZoneLayout zone="institution" /></RequireMemberRole>
      </RequireRole>
    ),
    children: zoneChildren(INSTITUTION_NAV, (item, page) =>
      item.memberRoles ? <RequireMemberRole roles={item.memberRoles}>{page}</RequireMemberRole> : page,
    ),
  },
  {
    path: '/admin',
    element: <RequireRole roles={STAFF}><ZoneLayout zone="admin" /></RequireRole>,
    children: zoneChildren(ADMIN_NAV, (item, page) =>
      item.platformRoles ? <RequireRole roles={item.platformRoles}>{page}</RequireRole> : page,
    ),
  },
  { path: '/403', element: <StatusPage code="403" /> },
  { path: '*', element: <StatusPage code="404" /> },
]
