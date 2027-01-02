import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { LoginPage } from './LoginPage'
import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut } from './authService'
import type { Profile } from './session'

vi.mock('./authService', () => ({
  signInWithPassword: vi.fn(),
  sendLoginOtp: vi.fn(),
  fetchAuthBundle: vi.fn(),
  signOut: vi.fn(),
  resendSignupOtp: vi.fn(),
  verifySignupOtp: vi.fn(),
}))

const profile = (over: Partial<Profile> = {}) => ({ id: 'u1', role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile

function StaffLogin() {
  const { state } = useLocation()
  return <p>STAFF LOGIN {(state as { from?: string } | null)?.from}</p>
}

function renderLogin(variant: 'user' | 'admin' = 'user', entry: string | { pathname: string; state: unknown } = '/login?as=student') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/login" element={<LoginPage variant={variant} />} />
        <Route path="/login/otp" element={<p>OTP PAGE</p>} />
        <Route path="/" element={<p>ME HOME</p>} />
        <Route path="/admin/login" element={<StaffLogin />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('อีเมล'), 'A@B.co')
  await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
  await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    vi.mocked(sendLoginOtp).mockResolvedValue({ ok: true, data: undefined })
  })

  it('shows the message for wrong credentials', async () => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: false, code: 'invalid_credentials' })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  })

  it('sends a learner without the second step straight home', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(signInWithPassword).toHaveBeenCalledWith('a@b.co', 'secret123')
    expect(await screen.findByText('ME HOME')).toBeInTheDocument()
  })

  it('sends the code and moves to the second step for an institution admin', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile({ role: 'institution_admin' }), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(sendLoginOtp).toHaveBeenCalledWith('a@b.co')
    expect(await screen.findByText('OTP PAGE')).toBeInTheDocument()
  })

  it('refuses non-staff on the staff login and signs out', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: [] })
    const user = userEvent.setup()
    renderLogin('admin')
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ไม่ใช่บัญชีเจ้าหน้าที่ระบบ')
    expect(signOut).toHaveBeenCalled()
  })

  it('shows the forgot-password link on every sign-in page and keeps the way back', () => {
    renderLogin('user', '/login?as=institution')
    expect(screen.getByRole('link', { name: 'ลืมรหัสผ่าน' })).toHaveAttribute('href', `/login/forgot?back=${encodeURIComponent('/login?as=institution')}`)
  })

  it('shows the forgot-password link on the staff sign-in too', () => {
    renderLogin('admin')
    expect(screen.getByRole('link', { name: 'ลืมรหัสผ่าน' })).toBeInTheDocument()
  })

  it('refuses suspended accounts', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile({ is_active: false }), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ถูกระงับ')
  })

  it('switches to email confirmation for unconfirmed accounts', async () => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: false, code: 'email_not_confirmed' })
    vi.mocked(resendSignupOtp).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(resendSignupOtp).toHaveBeenCalledWith('a@b.co')
    expect(await screen.findByRole('button', { name: 'ยืนยันอีเมล' })).toBeInTheDocument()
  })
  it('opens the form at once and marks the current role', async () => {
    const user = userEvent.setup()
    renderLogin('user', '/login')
    expect(screen.getByLabelText('อีเมล')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ผู้ใช้ทั่วไป' })).toHaveAttribute('aria-current', 'page')
    await user.type(screen.getByLabelText('อีเมล'), 'a@b.co')
    await user.click(screen.getByRole('link', { name: 'สถาบัน' }))
    expect(await screen.findByRole('heading', { name: 'เข้าสู่ระบบในฐานะสถาบัน' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'สถาบัน' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByLabelText('อีเมล')).toHaveValue('')
  })
  it('gives the keyboard to the current role link after a switch, but not on a first load', async () => {
    const user = userEvent.setup()
    renderLogin('user', '/login')
    expect(document.body).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'สถาบัน' }))
    expect(screen.getByRole('link', { name: 'สถาบัน' })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'ผู้ใช้ทั่วไป' }))
    expect(screen.getByRole('link', { name: 'ผู้ใช้ทั่วไป' })).toHaveFocus()
  })
  it('keeps the focus on the role link between /login and /admin/login', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/login" element={<LoginPage variant="admin" />} />
        </Routes>
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('link', { name: 'เจ้าหน้าที่' }))
    expect(screen.getByRole('link', { name: 'เจ้าหน้าที่' })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'สถาบัน' }))
    expect(screen.getByRole('link', { name: 'สถาบัน' })).toHaveFocus()
  })
  it('keeps the page to return to when the role changes', async () => {
    const user = userEvent.setup()
    renderLogin('user', { pathname: '/login', state: { from: '/me/settings' } })
    await user.click(screen.getByRole('link', { name: 'เจ้าหน้าที่' }))
    expect(await screen.findByText('STAFF LOGIN /me/settings')).toBeInTheDocument()
  })
  it('the staff form has no sign-up link', () => {
    renderLogin('admin')
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'ลงทะเบียน' })).not.toBeInTheDocument()
  })
  it('institution login refuses accounts outside any institution', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: [] })
    const user = userEvent.setup()
    renderLogin('user', '/login?as=institution')
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ไม่ใช่บัญชีของสถาบัน')
    expect(signOut).toHaveBeenCalled()
  })
  it('institution login refuses a plain member and sends staff to the second step', async () => {
    const m = (member_role: 'member' | 'issuer') => [{ institution_id: 'i1', member_role, institution_name: 'ม.ทดสอบ' }]
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: m('member') })
    const user = userEvent.setup()
    renderLogin('user', '/login?as=institution')
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ไม่ใช่บัญชีของสถาบัน')
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile({ role: 'educator' }), memberships: m('issuer') })
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    expect(await screen.findByText('OTP PAGE')).toBeInTheDocument()
  })
})
