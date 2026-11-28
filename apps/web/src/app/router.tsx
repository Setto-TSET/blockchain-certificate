import { lazy, Suspense, type ReactNode } from 'react'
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
import { JoinPage } from '../features/me/JoinPage'
import { DocumentsPage } from '../features/me/DocumentsPage'
import { MeDashboardPage } from '../features/me/MeDashboardPage'
import { ProfilePage } from '../features/me/ProfilePage'
import { SettingsPage } from '../features/me/SettingsPage'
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
const RevokePage = lazy(() => import('../features/institution/RevokePage').then((m) => ({ default: m.RevokePage })))
const AuditPage = lazy(() => import('../features/institution/AuditPage').then((m) => ({ default: m.AuditPage })))
const JoinRequestsPage = lazy(() => import('../features/institution/JoinRequestsPage').then((m) => ({ default: m.JoinRequestsPage })))
const MembersPage = lazy(() => import('../features/institution/MembersPage').then((m) => ({ default: m.MembersPage })))
const InstitutionDashboardPage = lazy(() => import('../features/institution/InstitutionDashboardPage').then((m) => ({ default: m.InstitutionDashboardPage })))
const AdminDashboardPage = lazy(() => import('../features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminsPage = lazy(() => import('../features/admin/AdminsPage').then((m) => ({ default: m.AdminsPage })))
const FilesPage = lazy(() => import('../features/admin/FilesPage').then((m) => ({ default: m.FilesPage })))
const LogsPage = lazy(() => import('../features/admin/LogsPage').then((m) => ({ default: m.LogsPage })))
const SystemPage = lazy(() => import('../features/admin/SystemPage').then((m) => ({ default: m.SystemPage })))
const UsersPage = lazy(() => import('../features/admin/UsersPage').then((m) => ({ default: m.UsersPage })))
const PrivacyPage = lazy(() => import('../features/public/LegalPage').then((m) => ({ default: m.PrivacyPage })))
const TermsPage = lazy(() => import('../features/public/LegalPage').then((m) => ({ default: m.TermsPage })))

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
  settings: <SettingsPage />,
}
const INSTITUTION_PAGES: Pages = {
  dashboard: <InstitutionDashboardPage />,
  audit: <AuditPage />,
  members: <MembersPage />,
  requests: <JoinRequestsPage />, // D-051
  // D-025: cut from the MVP — say so instead of "coming soon"
  jobs: <OutOfScopePage title="งานออกเกียรติบัตรหลายใบ" detail="เวอร์ชันนี้ออกเกียรติบัตรได้ทีละใบจากเมนู ออกเกียรติบัตร การออกหลายใบจากไฟล์ CSV เป็นงานในเวอร์ชันถัดไป" />,
  templates: <OutOfScopePage title="แม่แบบเกียรติบัตร" detail="เลือกแม่แบบเกียรติบัตรได้ 4 แบบที่หน้าอัปโหลดเกียรติบัตร (ให้ระบบสร้างเกียรติบัตร) การออกแบบแม่แบบของสถาบันเองเป็นงานในเวอร์ชันถัดไป" />,
  info: <InstitutionInfoPage />,
  issue: <IssuePage />,
  issued: <IssuedPage />,
  revoke: <RevokePage />, // D-042: book fig 22, several at once (one chain tx each)
}
const ADMIN_PAGES: Pages = {
  dashboard: <AdminDashboardPage />,
  // Staff keep their own profile and files too (same pages as the learner zone, inside the staff shell).
  profile: <ProfilePage />,
  upload: <UploadPage />,
  documents: <DocumentsPage />,
  settings: <SettingsPage />,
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
  { path: '/privacy', element: <Suspense fallback={<p className="p-8">กำลังโหลด…</p>}><PrivacyPage /></Suspense> },
  { path: '/terms', element: <Suspense fallback={<p className="p-8">กำลังโหลด…</p>}><TermsPage /></Suspense> },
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
