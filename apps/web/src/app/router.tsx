import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { StatusPage } from '../components/StatusPage'
import { RequireMemberRole, RequireRole, RequireSession } from '../features/auth/guards'
import { LoginOtpPage } from '../features/auth/LoginOtpPage'
import { LoginPage } from '../features/auth/LoginPage'
import type { MemberRole, UserRole } from '../features/auth/session'
import { RegisterPage } from '../features/auth/register/RegisterPage'
import { HomePage } from '../features/public/HomePage'
import { PublicInstitutionPage } from '../features/public/PublicInstitutionPage'
import { PublicPortfolioPage } from '../features/public/PublicPortfolioPage'
import { SearchPage } from '../features/public/SearchPage'
import { VerifyPage } from '../features/public/VerifyPage'
import { DocumentsPage } from '../features/me/DocumentsPage'
import { ProfilePage } from '../features/me/ProfilePage'
import { UploadPage } from '../features/me/UploadPage'
import { MyInstitutionsPage } from '../features/institution/MyInstitutionsPage'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, type NavItem } from './nav'
import { ZoneLayout } from './ZoneLayout'

// Institution and staff screens load on demand: a verifier opening /verify from a QR never downloads them.
const InstitutionInfoPage = lazy(() => import('../features/institution/InstitutionInfoPage').then((m) => ({ default: m.InstitutionInfoPage })))
const IssuePage = lazy(() => import('../features/institution/IssuePage').then((m) => ({ default: m.IssuePage })))
const IssuedPage = lazy(() => import('../features/institution/IssuedPage').then((m) => ({ default: m.IssuedPage })))
const RegisterInstitutionPage = lazy(() => import('../features/institution/RegisterInstitutionPage').then((m) => ({ default: m.RegisterInstitutionPage })))
const InstitutionsPage = lazy(() => import('../features/admin/InstitutionsPage').then((m) => ({ default: m.InstitutionsPage })))
const RequestsPage = lazy(() => import('../features/admin/RequestsPage').then((m) => ({ default: m.RequestsPage })))

const ME_ROLES: UserRole[] = ['learner', 'educator', 'institution_admin']
const STAFF: UserRole[] = ['platform_admin', 'super_admin']
const ANY_MEMBER: MemberRole[] = ['owner', 'admin', 'issuer', 'member']

/** Built pages by nav path; the rest stay placeholders until their phase. */
type Pages = Partial<Record<string, ReactNode>>
const ME_PAGES: Pages = {
  documents: <DocumentsPage />,
  upload: <UploadPage />,
  profile: <ProfilePage />,
  institutions: <MyInstitutionsPage />,
}
const INSTITUTION_PAGES: Pages = {
  info: <InstitutionInfoPage />,
  issue: <IssuePage />,
  issued: <IssuedPage />,
  revoke: <Navigate to="../issued" replace />, // D-025: revoke one at a time from the issued list
}
const ADMIN_PAGES: Pages = {
  requests: <RequestsPage />,
  institutions: <InstitutionsPage />,
}

function zoneChildren(nav: NavItem[], wrap: (item: NavItem, page: ReactNode) => ReactNode, pages: Pages = {}): RouteObject[] {
  return [
    { index: true, element: <Navigate to="dashboard" replace /> },
    ...nav.map((item) => ({ path: item.path, element: wrap(item, pages[item.path] ?? <PlaceholderPage title={item.label} />) })),
  ]
}

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/privacy', element: <PlaceholderPage title="นโยบายความเป็นส่วนตัว" backTo="/" /> },
  { path: '/terms', element: <PlaceholderPage title="เงื่อนไขการใช้งาน" backTo="/" /> },
  { path: '/verify', element: <VerifyPage /> },
  { path: '/verify/:id', element: <VerifyPage /> },
  { path: '/p/:slug', element: <PublicPortfolioPage /> },
  { path: '/search', element: <SearchPage /> },
  { path: '/org/:id', element: <PublicInstitutionPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/login/otp', element: <RequireSession><LoginOtpPage /></RequireSession> },
  { path: '/admin/login', element: <LoginPage variant="admin" /> },
  {
    path: '/me',
    element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
    children: zoneChildren(ME_NAV, (_item, page) => page, ME_PAGES),
  },
  // Must come before /institution/:instId, or "register" would be read as an institution id.
  { path: '/institution/register', element: <RequireRole roles={ME_ROLES}><Suspense fallback={<p className="p-8">กำลังโหลด…</p>}><RegisterInstitutionPage /></Suspense></RequireRole> },
  {
    path: '/institution/:instId',
    element: (
      <RequireRole roles={ME_ROLES}>
        <RequireMemberRole roles={ANY_MEMBER}><ZoneLayout zone="institution" /></RequireMemberRole>
      </RequireRole>
    ),
    children: zoneChildren(INSTITUTION_NAV, (item, page) =>
      item.memberRoles ? <RequireMemberRole roles={item.memberRoles}>{page}</RequireMemberRole> : page,
    INSTITUTION_PAGES),
  },
  {
    path: '/admin',
    element: <RequireRole roles={STAFF}><ZoneLayout zone="admin" /></RequireRole>,
    children: zoneChildren(ADMIN_NAV, (item, page) =>
      item.platformRoles ? <RequireRole roles={item.platformRoles}>{page}</RequireRole> : page,
    ADMIN_PAGES),
  },
  { path: '/403', element: <StatusPage code="403" /> },
  { path: '*', element: <StatusPage code="404" /> },
]
