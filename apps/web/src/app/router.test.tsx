import { describe, expect, it, vi } from 'vitest'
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
}

const issuerOf = (id: string): Membership => ({ institution_id: id, member_role: 'issuer', institution_name: 'มหาวิทยาลัยตัวอย่าง' })

describe('navigation rules', () => {
  it('hides admin-only institution menus from issuers', () => {
    const labels = visibleNav(INSTITUTION_NAV, 'educator', 'issuer').map((n) => n.path)
    expect(labels).toContain('issue')
    expect(labels).not.toContain('members')
  })
  it('shows only the home page and the overview to plain members', () => {
    expect(visibleNav(INSTITUTION_NAV, 'learner', 'member').map((n) => n.path)).toEqual(['home', 'dashboard'])
  })
  it('points หน้าหลัก at the public home page in every zone (D-074)', () => {
    for (const nav of [INSTITUTION_NAV, ADMIN_NAV]) expect(nav[0]).toMatchObject({ label: 'หน้าหลัก', href: '/' })
    expect(INSTITUTION_NAV.find((n) => n.path === 'dashboard')?.label).toBe('ภาพรวม')
  })
  it('hides super-admin menus from platform admins', () => {
    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).not.toContain('system')
    expect(visibleNav(ADMIN_NAV, 'super_admin').map((n) => n.path)).toContain('system')
  })
})

describe('routes', () => {
  it('learner reaches their zone', async () => {
    renderAt('/me/profile', 'learner')
    expect(await screen.findByRole('tab', { name: 'ข้อมูลส่วนตัว' })).toBeInTheDocument()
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
  it('learner is forbidden from /admin', async () => {
    renderAt('/admin/dashboard', 'learner')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('platform admin is forbidden from /admin/system', async () => {
    renderAt('/admin/system', 'platform_admin')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('staff can edit their own profile and keep files inside the staff zone', async () => {
    renderAt('/admin/upload', 'platform_admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'อัปโหลดไฟล์' })).toBeInTheDocument()
    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).toEqual(expect.arrayContaining(['profile', 'upload', 'documents']))
  })
  it('issuer can open issue page but not members', async () => {
    renderAt('/institution/i1/issue', 'educator', [issuerOf('i1')])
    expect(await screen.findByRole('heading', { level: 1, name: 'ออกเกียรติบัตร' })).toBeInTheDocument()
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
  })
})
