import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from './useAuth'
import { LoginOtpPage } from './LoginOtpPage'
import { sendLoginOtp, verifyLoginOtp } from './authService'
import type { Profile } from './session'

vi.mock('./authService', () => ({ sendLoginOtp: vi.fn(), verifyLoginOtp: vi.fn(), signOut: vi.fn() }))

const auth: AuthState = {
  session: { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'password' }] }))}.y`, user: { id: 'u1', email: 'boss@b.co' } } as Session,
  profile: { id: 'u1', role: 'super_admin', two_factor_enabled: true, is_active: true } as Profile,
  memberships: [],
  otpVerified: false,
  loading: false,
}

function renderOtp(state: { from?: string; sent?: boolean }) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[{ pathname: '/login/otp', state }]}>
        <Routes>
          <Route path="/login/otp" element={<LoginOtpPage />} />
          <Route path="/admin/users" element={<p>USERS</p>} />
          <Route path="/" element={<p>HOME PAGE</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('LoginOtpPage', () => {
  it('does not look signed in before the second step: the header is the logo only', () => {
    renderOtp({ sent: true })
    expect(within(screen.getByRole('banner')).getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^บัญชีของฉัน/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'เมนูสาธารณะ' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ใช้บัญชีอื่น' })).toBeInTheDocument()
  })

  it('verifies the code and returns to where the user was going', async () => {
    vi.mocked(verifyLoginOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    renderOtp({ from: '/admin/users', sent: true })
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    expect(verifyLoginOtp).toHaveBeenCalledWith('boss@b.co', '123456')
    expect(await screen.findByText('USERS')).toBeInTheDocument()
  })

  it('sends staff to the public home page when nothing else was asked for (D-074)', async () => {
    vi.mocked(verifyLoginOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    renderOtp({ sent: true })
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    expect(await screen.findByText('HOME PAGE')).toBeInTheDocument()
  })

  it('offers to send the code when it was not sent yet', async () => {
    vi.mocked(sendLoginOtp).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderOtp({})
    await user.click(screen.getByRole('button', { name: 'ส่งรหัสยืนยันไปที่อีเมล' }))
    expect(sendLoginOtp).toHaveBeenCalledWith('boss@b.co')
    expect(await screen.findByLabelText('รหัสหลักที่ 1')).toBeInTheDocument()
  })
})
