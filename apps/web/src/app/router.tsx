import { FullPageLoading } from '../components/FullPageLoading'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { StatusPage } from '../components/StatusPage'
import { RequireMemberRole, RequireRole, RequireSession } from '../features/auth/guards'
const LoginOtpPage = lazy(() => import('../features/auth/LoginOtpPage').then((m) => ({ default: m.LoginOtpPage })))
const ForgotPasswordPage = lazy(() => import('../features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })))
const LoginPage = lazy(() => import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
import type { MemberRole, UserRole } from '../features/auth/session'
const RegisterPage = lazy(() => import('../features/auth/register/RegisterPage').then((m) => ({ default: m.RegisterPage })))
// Public pages load on demand too, so /verify from a QR does not download the home page and its animations.
const loadHome = () => import('../features/public/HomePage').then((m) => ({ default: m.HomePage }))
const HomePage = lazy(loadHome)
// Opened on the home page: start its download now instead of waiting for the first render (lazy() reports a failure).
if (typeof window !== 'undefined' && window.location.pathname === '/' && import.meta.env.MODE !== 'test') void loadHome().catch(() => {})
const PublicInstitutionPage = lazy(() => import('../features/public/PublicInstitutionPage').then((m) => ({ default: m.PublicInstitutionPage })))
const PublicPortfolioPage = lazy(() => import('../features/public/PublicPortfolioPage').then((m) => ({ default: m.PublicPortfolioPage })))
const SearchPage = lazy(() => import('../features/public/SearchPage').then((m) => ({ default: m.SearchPage })))
const SharedFilePage = lazy(() => import('../features/public/SharedFilePage').then((m) => ({ default: m.SharedFilePage })))
const VerifyPage = lazy(() => import('../features/public/VerifyPage').then((m) => ({ default: m.VerifyPage })))
const JoinPage = lazy(() => import('../features/me/JoinPage').then((m) => ({ default: m.JoinPage })))
const DocumentsPage = lazy(() => import('../features/me/DocumentsPage').then((m) => ({ default: m.DocumentsPage })))
const ProfilePage = lazy(() => import('../features/me/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import('../features/me/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const MyInstitutionsPage = lazy(() => import('../features/institution/MyInstitutionsPage').then((m) => ({ default: m.MyInstitutionsPage })))
import { ADMIN_NAV, INSTITUTION_NAV, ISSUERS, ME_NAV, type NavItem } from './nav'
import { ZoneLayout } from './ZoneLayout'
import { OldPath } from './OldPath'

// Institution and staff screens load on demand: a verifier opening /verify from a QR never downloads them.
const InstitutionSettingsPage = lazy(() => import('../features/institution/TabbedPages').then((m) => ({ default: m.InstitutionSettingsPage })))
const IssuePage = lazy(() => import('../features/institution/IssuePage').then((m) => ({ default: m.IssuePage })))
const CertificatesPage = lazy(() => import('../features/institution/CertificatesPage').then((m) => ({ default: m.CertificatesPage })))
const RegisterInstitutionPage = lazy(() => import('../features/institution/RegisterInstitutionPage').then((m) => ({ default: m.RegisterInstitutionPage })))
const InstitutionsPage = lazy(() => import('../features/admin/InstitutionsPage').then((m) => ({ default: m.InstitutionsPage })))
const RequestsPage = lazy(() => import('../features/admin/RequestsPage').then((m) => ({ default: m.RequestsPage })))
const AuditPage = lazy(() => import('../features/institution/AuditPage').then((m) => ({ default: m.AuditPage })))
const PeoplePage = lazy(() => import('../features/institution/TabbedPages').then((m) => ({ default: m.PeoplePage })))
const InstitutionDashboardPage = lazy(() => import('../features/institution/InstitutionDashboardPage').then((m) => ({ default: m.InstitutionDashboardPage })))
const AdminDashboardPage = lazy(() => import('../features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminsPage = lazy(() => import('../features/admin/AdminsPage').then((m) => ({ default: m.AdminsPage })))
const FilesPage = lazy(() => import('../features/admin/FilesPage').then((m) => ({ default: m.FilesPage })))
const LogsPage = lazy(() => import('../features/admin/LogsPage').then((m) => ({ default: m.LogsPage })))
const SystemPage = lazy(() => import('../features/admin/SystemPage').then((m) => ({ default: m.SystemPage })))
const UsersPage = lazy(() => import('../features/admin/UsersPage').then((m) => ({ default: m.UsersPage })))
const NotificationsPage = lazy(() => import('../features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
const PrivacyPage = lazy(() => import('../features/public/LegalPage').then((m) => ({ default: m.PrivacyPage })))
const TermsPage = lazy(() => import('../features/public/LegalPage').then((m) => ({ default: m.TermsPage })))

const ME_ROLES: UserRole[] = ['learner', 'educator', 'institution_admin']
const STAFF: UserRole[] = ['platform_admin', 'super_admin']
const ANY_MEMBER: MemberRole[] = ['owner', 'admin', 'issuer', 'member']

/** Built pages by nav path; the rest stay placeholders until their phase. */
type Pages = Partial<Record<string, ReactNode>>
const ME_PAGES: Pages = {
  dashboard: <Navigate to="/" replace />, // D-062: the public home page is a person's หน้าหลัก
  documents: <DocumentsPage />,
  profile: <ProfilePage />,
  institutions: <MyInstitutionsPage />,
  settings: <SettingsPage />,
}
const INSTITUTION_PAGES: Pages = {
  dashboard: <InstitutionDashboardPage />,
  certificates: <CertificatesPage />, // D-085: the list, sharing and revoking
  members: <PeoplePage />, // D-085: join requests are its second tab
  audit: <AuditPage />,
  info: <InstitutionSettingsPage />, // D-085: templates are its second tab
}
const ADMIN_PAGES: Pages = {
  dashboard: <AdminDashboardPage />,
  // Staff keep their own profile and files too (same pages as the learner zone, inside the staff shell).
  profile: <ProfilePage />,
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

/** The upload pages from before D-085: the zone's folder with the add panel open. */
const OLD_UPLOAD: RouteObject = { path: 'upload', element: <Navigate to="../documents?add=1" relative="path" replace /> }

function zoneChildren(nav: NavItem[], wrap: (item: NavItem, page: ReactNode) => ReactNode, pages: Pages = {}): RouteObject[] {
  return [
    { index: true, element: <Navigate to="dashboard" replace /> },
    ...nav.filter((item) => !item.href).map((item) => ({ path: item.path, element: wrap(item, pages[item.path] ?? <PlaceholderPage title={item.label} />) })),
  ]
}

export const routes: RouteObject[] = [
  { path: '/', element: <Suspense fallback={<FullPageLoading />}><HomePage /></Suspense> },
  { path: '/privacy', element: <Suspense fallback={<FullPageLoading />}><PrivacyPage /></Suspense> },
  { path: '/terms', element: <Suspense fallback={<FullPageLoading />}><TermsPage /></Suspense> },
  { path: '/verify', element: <Suspense fallback={<FullPageLoading />}><VerifyPage /></Suspense> },
  { path: '/verify/:id', element: <Suspense fallback={<FullPageLoading />}><VerifyPage /></Suspense> },
  { path: '/p/:slug', element: <Suspense fallback={<FullPageLoading />}><PublicPortfolioPage /></Suspense> },
  { path: '/s/:token', element: <Suspense fallback={<FullPageLoading />}><SharedFilePage /></Suspense> },
  { path: '/search', element: <Suspense fallback={<FullPageLoading />}><SearchPage /></Suspense> },
  { path: '/org/:id', element: <Suspense fallback={<FullPageLoading />}><PublicInstitutionPage /></Suspense> },
  { path: '/register', element: <Suspense fallback={<FullPageLoading />}><RegisterPage /></Suspense> },
  { path: '/join/:code', element: <Suspense fallback={<FullPageLoading />}><JoinPage /></Suspense> },
  { path: '/login', element: <Suspense fallback={<FullPageLoading />}><LoginPage /></Suspense> },
  { path: '/login/forgot', element: <Suspense fallback={<FullPageLoading />}><ForgotPasswordPage /></Suspense> },
  { path: '/login/otp', element: <RequireSession><Suspense fallback={<FullPageLoading />}><LoginOtpPage /></Suspense></RequireSession> },
  { path: '/admin/login', element: <Suspense fallback={<FullPageLoading />}><LoginPage variant="admin" /></Suspense> },
  {
    path: '/me',
    element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
    children: [...zoneChildren(ME_NAV, (_item, page) => page, ME_PAGES), OLD_UPLOAD],
  },
  // Must come before /institution/:instId, or "register" would be read as an institution id.
  { path: '/institution/register', element: <RequireRole roles={ME_ROLES}><Suspense fallback={<FullPageLoading />}><RegisterInstitutionPage /></Suspense></RequireRole> },
  {
    path: '/institution/:instId',
    element: (
      <RequireRole roles={ME_ROLES}>
        <RequireMemberRole roles={ANY_MEMBER}><ZoneLayout zone="institution" /></RequireMemberRole>
      </RequireRole>
    ),
    children: [
      ...zoneChildren(INSTITUTION_NAV, (item, page) =>
        item.memberRoles ? <RequireMemberRole roles={item.memberRoles}>{page}</RequireMemberRole> : page,
      INSTITUTION_PAGES),
      { path: 'certificates/issue', element: <RequireMemberRole roles={ISSUERS}><IssuePage /></RequireMemberRole> },
      // Addresses from before D-085.
      { path: 'issued', element: <OldPath to="certificates" keepQ /> },
      { path: 'revoke', element: <OldPath to="certificates" keepQ /> },
      { path: 'issue', element: <OldPath to="certificates/issue" /> },
      { path: 'jobs', element: <OldPath to="certificates/issue" /> },
      { path: 'requests', element: <OldPath to="members" tab="requests" keepQ /> },
      { path: 'templates', element: <OldPath to="info" tab="templates" /> },
    ],
  },
  {
    path: '/admin',
    element: <RequireRole roles={STAFF}><ZoneLayout zone="admin" /></RequireRole>,
    children: [...zoneChildren(ADMIN_NAV, (item, page) =>
      item.platformRoles ? <RequireRole roles={item.platformRoles}>{page}</RequireRole> : page,
    ADMIN_PAGES), OLD_UPLOAD],
  },
  { path: '/notifications', element: <RequireRole roles={[...ME_ROLES, ...STAFF]}><Suspense fallback={<FullPageLoading />}><NotificationsPage /></Suspense></RequireRole> },
  { path: '/403', element: <StatusPage code="403" /> },
  { path: '*', element: <StatusPage code="404" /> },
]
