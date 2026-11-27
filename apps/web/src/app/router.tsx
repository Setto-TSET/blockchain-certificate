import type { ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { OutOfScopePage } from '../components/OutOfScopePage'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { StatusPage } from '../components/StatusPage'
import { RequireMemberRole, RequireRole, RequireSession } from '../features/auth/guards'
import { LoginOtpPage } from '../features/auth/LoginOtpPage'
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage'
import { LoginPage } from '../features/auth/LoginPage'
import type { MemberRole, UserRole } from '../features/auth/session'
import { RegisterPage } from '../features/auth/register/RegisterPage'
import { HomePage } from '../features/public/HomePage'
import { PublicInstitutionPage } from '../features/public/PublicInstitutionPage'
import { PublicPortfolioPage } from '../features/public/PublicPortfolioPage'
import { SearchPage } from '../features/public/SearchPage'
import { SharedFilePage } from '../features/public/SharedFilePage'
import { VerifyPage } from '../features/public/VerifyPage'
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage'
import { AdminsPage } from '../features/admin/AdminsPage'
import { FilesPage } from '../features/admin/FilesPage'
import { LogsPage } from '../features/admin/LogsPage'
import { SystemPage } from '../features/admin/SystemPage'
import { UsersPage } from '../features/admin/UsersPage'
import { JoinPage } from '../features/me/JoinPage'
import { MembersPage } from '../features/institution/MembersPage'
import { InstitutionsPage } from '../features/admin/InstitutionsPage'
import { RequestsPage } from '../features/admin/RequestsPage'
import { DocumentsPage } from '../features/me/DocumentsPage'
import { MeDashboardPage } from '../features/me/MeDashboardPage'
import { ProfilePage } from '../features/me/ProfilePage'
import { UploadPage } from '../features/me/UploadPage'
import { AuditPage } from '../features/institution/AuditPage'
import { InstitutionDashboardPage } from '../features/institution/InstitutionDashboardPage'
import { InstitutionInfoPage } from '../features/institution/InstitutionInfoPage'
import { IssuedPage } from '../features/institution/IssuedPage'
import { RevokePage } from '../features/institution/RevokePage'
import { IssuePage } from '../features/institution/IssuePage'
import { MyInstitutionsPage } from '../features/institution/MyInstitutionsPage'
import { RegisterInstitutionPage } from '../features/institution/RegisterInstitutionPage'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, type NavItem } from './nav'
import { ZoneLayout } from './ZoneLayout'

const ME_ROLES: UserRole[] = ['learner', 'educator', 'institution_admin']
const STAFF: UserRole[] = ['platform_admin', 'super_admin']
const ANY_MEMBER: MemberRole[] = ['owner', 'admin', 'issuer', 'member']

/** Built pages by nav path; the rest stay placeholders until their phase. */
type Pages = Partial<Record<string, ReactNode>>
const ME_PAGES: Pages = {
  dashboard: <MeDashboardPage />,
  documents: <DocumentsPage />,
  upload: <UploadPage />,
  profile: <ProfilePage />,
  institutions: <MyInstitutionsPage />,
}
const INSTITUTION_PAGES: Pages = {
  dashboard: <InstitutionDashboardPage />,
  audit: <AuditPage />,
  members: <MembersPage />,
  // D-025: cut from the MVP — say so instead of "coming soon"
  jobs: <OutOfScopePage title="งานออกเกียรติบัตรหลายใบ" detail="เวอร์ชันนี้ออกเกียรติบัตรได้ทีละใบจากเมนู ออกเกียรติบัตร การออกหลายใบจากไฟล์ CSV เป็นงานในเวอร์ชันถัดไป" />,
  templates: <OutOfScopePage title="แม่แบบเกียรติบัตร" detail="เวอร์ชันนี้ใช้แม่แบบเกียรติบัตรมาตรฐานของระบบ การออกแบบแม่แบบของสถาบันเองเป็นงานในเวอร์ชันถัดไป" />,
  info: <InstitutionInfoPage />,
  issue: <IssuePage />,
  issued: <IssuedPage />,
  revoke: <RevokePage />, // D-039: book fig 22, several at once (one chain tx each)
}
const ADMIN_PAGES: Pages = {
  dashboard: <AdminDashboardPage />,
  // Staff keep their own profile and files too (same pages as the learner zone, inside the staff shell).
  profile: <ProfilePage />,
  upload: <UploadPage />,
  documents: <DocumentsPage />,
  users: <UsersPage />,
  admins: <AdminsPage />,
  logs: <LogsPage />,
  files: <FilesPage />,
  system: <SystemPage />,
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
  { path: '/s/:token', element: <SharedFilePage /> },
  { path: '/search', element: <SearchPage /> },
  { path: '/org/:id', element: <PublicInstitutionPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/join/:code', element: <JoinPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/login/forgot', element: <ForgotPasswordPage /> },
  { path: '/login/otp', element: <RequireSession><LoginOtpPage /></RequireSession> },
  { path: '/admin/login', element: <LoginPage variant="admin" /> },
  {
    path: '/me',
    element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
    children: zoneChildren(ME_NAV, (_item, page) => page, ME_PAGES),
  },
  // Must come before /institution/:instId, or "register" would be read as an institution id.
  { path: '/institution/register', element: <RequireRole roles={ME_ROLES}><RegisterInstitutionPage /></RequireRole> },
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
