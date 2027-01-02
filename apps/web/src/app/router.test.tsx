import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../features/auth/useAuth'
import type { Membership, Profile } from '../features/auth/session'
import { routes } from './router'
import { ADMIN_NAV, INSTITUTION_NAV, visibleNav } from './nav'

vi.mock('../features/auth/authService', () => ({ signOut: vi.fn() }))
vi.mock('../services/members', async (load) => ({
  ...(await load<typeof import('../services/members')>()),
  listMembers: vi.fn().mockResolvedValue([]), listInvitations: vi.fn().mockResolvedValue([]),
  listMemberCertificates: vi.fn().mockResolvedValue({}), listJoinRequests: vi.fn().mockResolvedValue([]),
}))
vi.mock('../services/certificates', async (load) => ({ ...(await load<typeof import('../services/certificates')>()), listAllIssued: vi.fn().mockResolvedValue([]) }))
vi.mock('../services/institutions', () => ({
  getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'มหาวิทยาลัยตัวอย่าง', address: 'กรุงเทพฯ', contact_email: null, website: null, status: 'approved' }),
}))

const session = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'otp' }] }))}.y`, user: { id: 'u1' } } as Session

function renderAt(path: string, role: Profile['role'], memberships: Membership[] = []) {
  const auth: AuthState = {
    session,
    profile: { id: 'u1', role, first_name: 'ทดสอบ', last_name: 'ระบบ', two_factor_enabled: false, is_active: true } as Profile,
    memberships,
    otpVerified: true,
    loading: false,
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}

const issuerOf = (id: string): Membership => ({ institution_id: id, member_role: 'issuer', institution_name: 'มหาวิทยาลัยตัวอย่าง' })

// The pages these tests open are loaded first: on a busy computer the first import of a lazy() page takes longer
// than the 1000 ms that findBy and vi.waitFor wait, which should cover only the rendering.
beforeAll(async () => {
  await Promise.all([
    import('../features/public/HomePage'), import('../features/public/LegalPage'),
    import('../features/me/ProfilePage'), import('../features/me/DocumentsPage'),
    import('../features/institution/TabbedPages'), import('../features/institution/CertificatesPage'),
    import('../features/institution/IssuePage'), import('../features/institution/InstitutionDashboardPage'),
    import('../features/institution/AuditPage'),
  ])
}, 60_000)

describe('navigation rules', () => {
  it.each([
    ['owner', ['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน']],
    ['admin', ['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน']],
    ['issuer', ['ภาพรวม', 'เกียรติบัตร']],
    ['member', ['ภาพรวม']],
  ] as const)('an institution %s sees %j', (role, labels) => {
    expect(visibleNav(INSTITUTION_NAV, 'learner', role).map((n) => n.label)).toEqual(labels)
  })
  it('staff keep หน้าหลัก in the menu (D-074)', () => {
    expect(ADMIN_NAV[0]).toMatchObject({ label: 'หน้าหลัก', href: '/' })
  })
  it('hides super-admin menus from platform admins', () => {
    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).not.toContain('system')
    expect(visibleNav(ADMIN_NAV, 'super_admin').map((n) => n.path)).toContain('system')
  })
})

describe('routes', () => {
  it('learner reaches their zone', async () => {
    renderAt('/me/profile', 'learner')
    expect(await screen.findByRole('textbox', { name: 'ชื่อ' })).toBeInTheDocument()
  })
  it('a signed-in person\'s หน้าหลัก is the public home with the menu in a drawer (D-062)', async () => {
    renderAt('/me/dashboard', 'learner')
    const menu = await screen.findByRole('button', { name: 'เปิดเมนู' })
    expect(screen.queryByRole('link', { name: 'เข้าสู่ระบบ' })).not.toBeInTheDocument()
    const drawer = document.getElementById('zone-nav')!
    expect(drawer).toHaveAttribute('inert')
    await userEvent.setup().click(menu)
    expect(drawer).not.toHaveAttribute('inert')
    expect(within(drawer).getByRole('link', { name: 'ข้อมูลส่วนตัว' })).toHaveAttribute('href', '/me/profile')
    expect(within(drawer).getByRole('link', { name: 'หน้าหลัก' })).toHaveAttribute('href', '/')
  })
  it('the personal zone names its folder once: the breadcrumb starts at หน้าหลัก, the menu has no title line', async () => {
    renderAt('/me/profile', 'learner')
    const crumbs = within(await screen.findByRole('navigation', { name: 'ตำแหน่งหน้า' }))
    expect(crumbs.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['หน้าหลัก', 'ข้อมูลส่วนตัว'])
    expect(crumbs.getByRole('link', { name: 'หน้าหลัก' })).toHaveAttribute('href', '/')
    expect(within(document.getElementById('zone-nav')!).getAllByText(/แฟ้มสะสมผลงาน/)).toHaveLength(1)
  })
  it('learner is forbidden from /admin', async () => {
    renderAt('/admin/dashboard', 'learner')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('platform admin is forbidden from /admin/system', async () => {
    renderAt('/admin/system', 'platform_admin')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('staff have their own profile and files inside the staff zone', () => {
    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).toEqual(expect.arrayContaining(['profile', 'documents']))
  })
  it.each([['me', 'learner', 'แฟ้มสะสมผลงาน'], ['admin', 'platform_admin', 'ไฟล์ของฉัน']] as const)('the old upload page of /%s opens the add panel of the folder', async (zone, role, title) => {
    const router = renderAt(`/${zone}/upload`, role)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(router.state.location.pathname + router.state.location.search).toBe(`/${zone}/documents?add=1`)
    expect(screen.getByRole('dialog', { name: 'เพิ่มไฟล์' })).toBeInTheDocument()
  })
  it('issuer is forbidden from members page', async () => {
    renderAt('/institution/i1/members', 'educator', [issuerOf('i1')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it.each([
    ['members', 'สมาชิก'], ['members?tab=requests', 'คำขอเข้าร่วมสถาบัน'],
    ['info', 'ข้อมูลสถาบัน'], ['info?tab=templates', 'แม่แบบเกียรติบัตร'],
  ])('the document title follows the open tab: %s', async (path, title) => {
    renderAt(`/institution/i1/${path}`, 'learner', [{ ...issuerOf('i1'), member_role: 'owner' }])
    await vi.waitFor(() => expect(document.title).toBe(`${title} · CertChain`))
    expect(await screen.findByRole('tab', { name: title, selected: true })).toBeInTheDocument()
    expect(document.title).toBe(`${title} · CertChain`)
  })
  it('unknown path shows 404', async () => {
    renderAt('/nope', 'learner')
    expect(await screen.findByText('ไม่พบหน้าที่ต้องการ')).toBeInTheDocument()
  })
})

describe('institution zone', () => {
  const member = (member_role: Membership['member_role']): Membership => ({ ...issuerOf('i1'), member_role })

  it.each([
    ['issued?q=ก', '/institution/i1/certificates', '?q=ก'],
    ['issued?page=2', '/institution/i1/certificates', ''],
    ['revoke?q=ก', '/institution/i1/certificates', '?q=ก'],
    ['issue', '/institution/i1/certificates/issue', ''],
    ['jobs', '/institution/i1/certificates/issue', ''],
    ['requests', '/institution/i1/members', '?tab=requests'],
    ['requests?q=ก', '/institution/i1/members', '?tab=requests&q=ก'],
    ['templates', '/institution/i1/info', '?tab=templates'],
  ])('the old address %s goes to %s%s, without a history entry of its own', async (old, pathname, search) => {
    const router = renderAt(`/institution/i1/${old}`, 'learner', [member('owner')])
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe(pathname)
      expect(decodeURIComponent(router.state.location.search)).toBe(search)
    })
    expect(router.state.historyAction).toBe('REPLACE')
  })
  it.each(['requests', 'templates'])('a redirect does not get an issuer past the guard: %s', async (old) => {
    renderAt(`/institution/i1/${old}`, 'educator', [issuerOf('i1')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it.each(['certificates', 'certificates/issue', 'issued', 'revoke', 'issue', 'jobs', 'requests', 'templates'])('a plain member cannot open %s', async (path) => {
    renderAt(`/institution/i1/${path}`, 'learner', [member('member')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('issuer opens the issue page; its menu item stays marked and the title says what the page does', async () => {
    renderAt('/institution/i1/certificates/issue', 'educator', [issuerOf('i1')])
    expect(await screen.findByRole('heading', { level: 1, name: 'ออกเกียรติบัตร' })).toBeInTheDocument()
    const top = screen.getByRole('navigation', { name: 'เมนูสถาบัน' })
    expect(within(top).getByRole('link', { name: 'เกียรติบัตร' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'CertChain หน้าแรก' })).toHaveAttribute('href', '/')
    expect(document.title).toBe('ออกเกียรติบัตร · CertChain')
  })
  it('the phone menu shows three items and the rest under เพิ่มเติม', async () => {
    renderAt('/institution/i1/dashboard', 'learner', [member('owner')])
    const bottom = await screen.findByRole('navigation', { name: 'เมนูสถาบันบนมือถือ' })
    expect(within(bottom).getAllByRole('link')).toHaveLength(3)
    await userEvent.setup().click(within(bottom).getByRole('button', { name: 'เพิ่มเติม' }))
    expect(within(bottom).getAllByRole('link').map((a) => a.textContent)).toEqual(['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน'])
  })
  it('choosing from เพิ่มเติม by keyboard closes it, keeps the focus on it and marks it', async () => {
    const router = renderAt('/institution/i1/info', 'learner', [member('owner')])
    const bottom = await screen.findByRole('navigation', { name: 'เมนูสถาบันบนมือถือ' })
    const more = within(bottom).getByRole('button', { name: 'เพิ่มเติม' })
    const user = userEvent.setup()
    expect(more).toHaveAttribute('aria-current', 'true')
    more.focus()
    await user.keyboard('{Enter}')
    // The page shown, picked again: the address does not change, the panel still has to close.
    within(bottom).getByRole('link', { name: 'ข้อมูลสถาบัน' }).focus()
    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe('/institution/i1/info')
    expect(within(bottom).getAllByRole('link')).toHaveLength(3)
    expect(more).toHaveFocus()
  })
  it('an issuer has no เพิ่มเติม', async () => {
    renderAt('/institution/i1/dashboard', 'educator', [issuerOf('i1')])
    const bottom = await screen.findByRole('navigation', { name: 'เมนูสถาบันบนมือถือ' })
    expect(within(bottom).queryByRole('button')).toBeNull()
  })
})

describe('which institution is open, where the header does not show it', () => {
  const owner = { ...issuerOf('i1'), member_role: 'owner' as const }
  const line = async () => (await screen.findByRole('main')).querySelector(':scope > p')

  it.each(['certificates', 'certificates/issue', 'members', 'audit', 'info?tab=templates'])('%s names it above the page', async (path) => {
    renderAt(`/institution/i1/${path}`, 'learner', [owner])
    const p = await line()
    expect(p).toHaveTextContent('มหาวิทยาลัยตัวอย่าง')
    expect(p).toHaveClass('truncate', 'xl:hidden')
    expect(p).toHaveAttribute('title', 'มหาวิทยาลัยตัวอย่าง')
  })
  it.each(['dashboard', 'info'])('%s leads with the name itself, so it is not repeated', async (path) => {
    renderAt(`/institution/i1/${path}`, 'learner', [owner])
    expect(await line()).toBeNull()
  })
  it('shows no empty line when the name is missing', async () => {
    renderAt('/institution/i1/certificates', 'learner', [{ ...owner, institution_name: '' }])
    expect(await line()).toBeNull()
  })
  it('the audit page keeps its full title in the document title', async () => {
    renderAt('/institution/i1/audit', 'learner', [owner])
    await vi.waitFor(() => expect(document.title).toBe('ประวัติการทำรายการ · CertChain'))
  })
})

describe('legal pages', () => {
  it.each([
    ['/privacy', 'นโยบายความเป็นส่วนตัว', ['controller', 'data', 'blockchain', 'retention', 'rights', 'contact'], '/terms'],
    ['/terms', 'เงื่อนไขการใช้งาน', ['service', 'institutions', 'verification', 'availability', 'law', 'contact'], '/privacy'],
  ])('%s renders its heading, a working table of contents and a link to the other page', async (path, title, ids, other) => {
    renderAt(path, 'learner')
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    const toc = screen.getByRole('navigation', { name: 'สารบัญ' })
    const targets = Array.from(toc.querySelectorAll('a'), (a) => a.getAttribute('href') ?? '')
    expect(targets).toEqual(expect.arrayContaining(ids.map((id) => `#${id}`)))
    // every anchor lands on a section that exists on the page
    for (const href of targets) expect(document.getElementById(href.slice(1))).not.toBeNull()
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === other)).toBe(true)
    // no blank left for the owner to fill in
    expect(document.querySelector('main')?.textContent).not.toMatch(/\[[^\]]*\]/)
  })
})
