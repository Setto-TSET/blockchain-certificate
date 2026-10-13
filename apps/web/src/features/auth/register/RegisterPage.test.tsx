import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { RegisterPage } from './RegisterPage'
import { signUp, verifySignupOtp } from '../authService'

vi.mock('../authService', () => ({
  signUp: vi.fn(),
  verifySignupOtp: vi.fn(),
  resendSignupOtp: vi.fn(),
}))

async function fillUntilAccount(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText(/นักเรียน\/นักศึกษา/))
  await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
  await user.type(screen.getByLabelText('ชื่อ'), 'ธนกร')
  await user.type(screen.getByLabelText('นามสกุล'), 'ศรีวัฒน์')
  await user.selectOptions(screen.getByLabelText('ระดับการศึกษา'), 'higher')
  await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
  await user.type(screen.getByLabelText('อีเมล'), 'Thanakorn@Example.com')
  await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
}

describe('RegisterPage', () => {
  it('creates the account with role metadata, verifies the code, and welcomes the user', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifySignupOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'สร้างบัญชี' }))
    expect(signUp).toHaveBeenCalledWith({
      email: 'thanakorn@example.com',
      password: 'secret123',
      meta: { role: 'learner', first_name: 'ธนกร', last_name: 'ศรีวัฒน์', education_level: 'higher', university: undefined, position: undefined, consent_version: 'v1' },
    })
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'ยืนยันอีเมล' }))
    expect(verifySignupOtp).toHaveBeenCalledWith('thanakorn@example.com', '123456')
    expect(await screen.findByText('ยินดีต้อนรับสู่ CertChain!')).toBeInTheDocument()
    expect(sessionStorage.getItem('register-draft')).toBeNull()
  })

  it('shows the signup error and stays on the account step', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: false, code: 'email_already_registered' })
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'สร้างบัญชี' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('อีเมลนี้มีบัญชีอยู่แล้ว')
  })

  it('never stores the password in the draft', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await waitFor(() => expect(sessionStorage.getItem('register-draft')).toContain('Thanakorn@Example.com'))
    expect(sessionStorage.getItem('register-draft')).not.toContain('secret123')
  })
})
