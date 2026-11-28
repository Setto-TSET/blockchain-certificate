import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForgotPasswordPage } from './ForgotPasswordPage'
import { loginReturnPath } from './loginPath'
import { sendPasswordResetCode, setNewPassword, verifyRecoveryOtp } from './authService'

vi.mock('./authService', () => ({ sendPasswordResetCode: vi.fn(), verifyRecoveryOtp: vi.fn(), setNewPassword: vi.fn() }))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/login/forgot']}>
      <Routes>
        <Route path="/login/forgot" element={<ForgotPasswordPage />} />
        <Route path="/login" element={<p>LOGIN</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('loginReturnPath', () => {
  it('returns to our own sign-in pages only', () => {
    expect(loginReturnPath('/admin/login')).toBe('/admin/login')
    expect(loginReturnPath('/login?as=institution')).toBe('/login?as=institution')
    expect(loginReturnPath('https://evil.example')).toBe('/login')
    expect(loginReturnPath('//evil.example/login')).toBe('/login')
    expect(loginReturnPath(null)).toBe('/login')
  })
})

describe('ForgotPasswordPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('email → code → new password, then back to sign-in', async () => {
    vi.mocked(sendPasswordResetCode).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifyRecoveryOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    vi.mocked(setNewPassword).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('อีเมล'), ' Bowon@Example.com ')
    await user.click(screen.getByRole('button', { name: 'ส่งรหัสยืนยัน' }))
    expect(sendPasswordResetCode).toHaveBeenCalledWith('bowon@example.com')

    await user.click(await screen.findByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('654321')
    await user.click(screen.getByRole('button', { name: 'ยืนยันรหัส' }))
    expect(verifyRecoveryOtp).toHaveBeenCalledWith('bowon@example.com', '654321')

    await user.type(await screen.findByLabelText('รหัสผ่านใหม่'), 'newpass123')
    await user.type(screen.getByLabelText('ยืนยันรหัสผ่านใหม่'), 'newpass123')
    await user.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่านใหม่' }))
    expect(setNewPassword).toHaveBeenCalledWith('newpass123')
    expect(await screen.findByText('LOGIN')).toBeInTheDocument()
  })

  it('refuses a weak or mismatched new password before calling the server', async () => {
    vi.mocked(sendPasswordResetCode).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifyRecoveryOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText('อีเมล'), 'a@b.co')
    await user.click(screen.getByRole('button', { name: 'ส่งรหัสยืนยัน' }))
    await user.click(await screen.findByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('111111')
    await user.click(screen.getByRole('button', { name: 'ยืนยันรหัส' }))
    await user.type(await screen.findByLabelText('รหัสผ่านใหม่'), 'newpass123')
    await user.type(screen.getByLabelText('ยืนยันรหัสผ่านใหม่'), 'newpass124')
    await user.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่านใหม่' }))
    expect(await screen.findByText('รหัสผ่านทั้งสองช่องไม่ตรงกัน')).toBeInTheDocument()
    expect(setNewPassword).not.toHaveBeenCalled()
  })
})
