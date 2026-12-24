import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { RegisterPage } from './RegisterPage'
import { signUp, verifySignupOtp } from '../authService'
import { registerInstitution } from '../../../services/institutions'

vi.mock('../authService', () => ({ signUp: vi.fn(), verifySignupOtp: vi.fn(), resendSignupOtp: vi.fn() }))
vi.mock('../../../services/institutions', () => ({ registerInstitution: vi.fn() }))

const renderAt = (entry: string) => render(<MemoryRouter initialEntries={[entry]}><RegisterPage /></MemoryRouter>)

async function fillPasswords(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
  await user.type(screen.getByLabelText('ยืนยันรหัสผ่าน'), 'secret123')
}

async function verify(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
  await user.keyboard('123456')
  await user.click(screen.getByRole('button', { name: 'ยืนยันอีเมล' }))
}

describe('RegisterPage', () => {
  it('student form (book fig 7): creates the account, verifies the code, shows success', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifySignupOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    renderAt('/register')
    await user.type(screen.getByLabelText('ชื่อ-นามสกุล'), 'ธนกร ศรีวัฒน์')
    await user.type(screen.getByLabelText('อีเมล'), 'Thanakorn@Example.com')
    await fillPasswords(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'ลงทะเบียน' }))
    expect(signUp).toHaveBeenCalledWith({
      email: 'thanakorn@example.com',
      password: 'secret123',
      meta: { role: 'learner', first_name: 'ธนกร', last_name: 'ศรีวัฒน์', university: undefined, consent_version: 'v2' },
    })
    await verify(user)
    expect(verifySignupOtp).toHaveBeenCalledWith('thanakorn@example.com', '123456')
    expect(await screen.findByText('ลงทะเบียนสำเร็จ', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'เรียบร้อย' })).toHaveAttribute('href', '/me/dashboard')
    expect(sessionStorage.getItem('register-draft-student')).toBeNull()
  })

  it('institution form (book fig 9): sends the institution for verification after the email is confirmed', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifySignupOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    vi.mocked(registerInstitution).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'pending' } })
    const user = userEvent.setup()
    renderAt('/register?as=institution')
    await user.type(screen.getByLabelText('ชื่อสถาบัน'), 'มหาวิทยาลัยทดสอบ')
    await user.type(screen.getByLabelText('อีเมล'), 'reg@test.ac.th')
    await user.type(screen.getByLabelText('ที่อยู่'), 'กรุงเทพฯ')
    await fillPasswords(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'ลงทะเบียน' }))
    await verify(user)
    await waitFor(() => expect(registerInstitution).toHaveBeenCalledWith({ name: 'มหาวิทยาลัยทดสอบ', address: 'กรุงเทพฯ', contact_email: 'reg@test.ac.th', website: '' }))
    expect(await screen.findByRole('link', { name: 'เรียบร้อย' })).toHaveAttribute('href', '/me/institutions')
  })

  it('rejects mismatched passwords before calling the server', async () => {
    vi.mocked(signUp).mockClear()
    const user = userEvent.setup()
    renderAt('/register')
    await user.type(screen.getByLabelText('ชื่อ-นามสกุล'), 'ก ข')
    await user.type(screen.getByLabelText('อีเมล'), 'a@b.co')
    await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
    await user.type(screen.getByLabelText('ยืนยันรหัสผ่าน'), 'secret124')
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'ลงทะเบียน' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสผ่านทั้งสองช่องไม่ตรงกัน')
    expect(signUp).not.toHaveBeenCalled()
  })

  it('keeps the keyboard in the form after changing the kind of account: the step heading takes it, as on a first load', async () => {
    const user = userEvent.setup()
    renderAt('/register')
    expect(screen.getByRole('heading', { name: 'กรอกข้อมูล' })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'ลงทะเบียนสถาบัน' }))
    expect(screen.getByLabelText('ชื่อสถาบัน')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'กรอกข้อมูล' })).toHaveFocus()
  })

  it('focuses the saved draft question after changing to a kind that has a draft', async () => {
    sessionStorage.setItem('register-draft-institution', JSON.stringify({ index: 0, data: { institution_name: 'ก' } }))
    const user = userEvent.setup()
    renderAt('/register')
    await user.click(screen.getByRole('link', { name: 'ลงทะเบียนสถาบัน' }))
    expect(screen.getByRole('heading', { name: 'มีข้อมูลที่กรอกค้างไว้' })).toHaveFocus()
    sessionStorage.removeItem('register-draft-institution')
  })

  it('never stores passwords in the draft', async () => {
    const user = userEvent.setup()
    renderAt('/register')
    await user.type(screen.getByLabelText('อีเมล'), 'Thanakorn@Example.com')
    await fillPasswords(user)
    await waitFor(() => expect(sessionStorage.getItem('register-draft-student')).toContain('Thanakorn@Example.com'))
    expect(sessionStorage.getItem('register-draft-student')).not.toContain('secret123')
  })
})
