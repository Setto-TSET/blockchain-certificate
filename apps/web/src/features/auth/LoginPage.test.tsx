import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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

function renderLogin(variant: 'user' | 'admin' = 'user', entry = '/login?as=student') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/login" element={<LoginPage variant={variant} />} />
        <Route path="/login/otp" element={<p>OTP PAGE</p>} />
        <Route path="/me/dashboard" element={<p>ME HOME</p>} />
        <Route path="/admin/login" element={<p>STAFF LOGIN</p>} />
        <Route path="/institution/:id/dashboard" element={<p>INSTITUTION HOME</p>} />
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
  it('asks for the role first (book fig 11) and sends staff to their own page', async () => {
    const user = userEvent.setup()
    renderLogin('user', '/login')
    expect(screen.queryByLabelText('อีเมล')).toBeNull()
    await user.click(screen.getByRole('button', { name: /^สถาบัน/ }))
    expect(await screen.findByRole('heading', { name: 'เข้าสู่ระบบในฐานะสถาบัน' })).toBeInTheDocument()
  })
  it('opens the staff page from the picker', async () => {
    const user = userEvent.setup()
    renderLogin('user', '/login')
    await user.click(screen.getByRole('button', { name: /เจ้าหน้าที่/ }))
    expect(await screen.findByText('STAFF LOGIN')).toBeInTheDocument()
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
