import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Membership, Profile } from '../auth/session'
import { Toaster } from '../../components/ui/Toaster'
import { deleteMyAccount, downloadJson, exportMyData, setNotifyEmail, setTwoFactor } from '../../services/account'
import { signOut, signOutEverywhere } from '../auth/authService'
import { SettingsPage } from './SettingsPage'

vi.mock('../../services/account', () => ({
  setTwoFactor: vi.fn(), setNotifyEmail: vi.fn(), deleteMyAccount: vi.fn(), exportMyData: vi.fn(), downloadJson: vi.fn(),
}))
vi.mock('../auth/authService', () => ({ signOut: vi.fn(), signOutEverywhere: vi.fn() }))
const ensure = vi.fn<() => Promise<boolean>>()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const EMAIL = 'somying@example.com'
const profile = (over: Partial<Profile> = {}) =>
  ({ id: 'u1', role: 'learner', email: EMAIL, two_factor_enabled: false, notify_email: true, is_active: true, ...over }) as Profile

function renderPage(o: { p?: Profile | null; memberships?: Membership[]; loading?: boolean } = {}) {
  const auth: AuthState = {
    session: { user: { id: 'u1', email: EMAIL } } as Session,
    profile: o.p === undefined ? profile() : o.p,
    memberships: o.memberships ?? [],
    otpVerified: true,
    loading: o.loading ?? false,
  }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/me/settings']}>
          <Routes>
            <Route path="/me/settings" element={<SettingsPage />} />
            <Route path="/" element={<p>หน้าแรก</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
      <Toaster />
    </QueryClientProvider>,
  )
}

const tfaSwitch = () => screen.getByRole('switch', { name: 'การยืนยัน 2 ขั้นตอน' })

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
})

describe('SettingsPage', () => {
  it('shows all five sections', () => {
    renderPage()
    for (const name of ['การยืนยัน 2 ขั้นตอน', 'การแจ้งเตือนทางอีเมล', 'ออกจากระบบทุกอุปกรณ์', 'ส่งออกข้อมูลของฉัน', 'ลบบัญชี']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.getByText(/อีเมลด้านความปลอดภัย/)).toBeInTheDocument()
  })

  it('loading state', () => {
    renderPage({ loading: true, p: null })
    expect(screen.getByLabelText('กำลังโหลด')).toBeInTheDocument()
  })

  it('missing profile shows an error with a way out', () => {
    renderPage({ p: null })
    expect(screen.getByRole('alert')).toHaveTextContent('ไม่พบข้อมูลบัญชี')
    expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })

  it('optional 2FA: reauth first, then the API, then a success toast', async () => {
    vi.mocked(setTwoFactor).mockResolvedValue({ ok: true, data: { two_factor_enabled: true } })
    renderPage()
    expect(tfaSwitch()).toHaveAttribute('aria-checked', 'false')
    expect(tfaSwitch()).toBeEnabled()
    await userEvent.click(tfaSwitch())
    expect(ensure).toHaveBeenCalled()
    expect(setTwoFactor).toHaveBeenCalledWith(true)
    expect(await screen.findByText('เปิดการยืนยัน 2 ขั้นตอนแล้ว')).toBeInTheDocument()
  })

  it('2FA is not changed when reauth is cancelled', async () => {
    ensure.mockResolvedValue(false)
    renderPage({ p: profile({ two_factor_enabled: true }) })
    await userEvent.click(tfaSwitch())
    expect(setTwoFactor).not.toHaveBeenCalled()
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง')).toBeInTheDocument()
  })

  it('forced 2FA for admin roles: shown on, locked, with the reason', async () => {
    renderPage({ p: profile({ role: 'institution_admin', two_factor_enabled: false }) })
    expect(tfaSwitch()).toHaveAttribute('aria-checked', 'true')
    expect(tfaSwitch()).toBeDisabled()
    expect(screen.getByText(/บัญชีผู้ดูแลสถาบันต้องใช้การยืนยัน 2 ขั้นตอนเสมอ/)).toBeInTheDocument()
    await userEvent.click(tfaSwitch())
    expect(setTwoFactor).not.toHaveBeenCalled()
  })

  it('forced 2FA for an issuing membership names the institution', () => {
    renderPage({ p: profile({ role: 'educator' }), memberships: [{ institution_id: 'i1', member_role: 'issuer', institution_name: 'โรงเรียนสาธิต' }] })
    expect(tfaSwitch()).toBeDisabled()
    expect(tfaSwitch()).toHaveAccessibleDescription(/ผู้มีสิทธิ์ออกเกียรติบัตรของ โรงเรียนสาธิต/)
  })

  it('a plain member is not forced', () => {
    renderPage({ p: profile({ role: 'educator' }), memberships: [{ institution_id: 'i1', member_role: 'member', institution_name: 'x' }] })
    expect(tfaSwitch()).toBeEnabled()
  })

  it('email notifications toggle', async () => {
    vi.mocked(setNotifyEmail).mockResolvedValue({ ok: true, data: undefined })
    renderPage()
    const sw = screen.getByRole('switch', { name: 'รับอีเมลแจ้งเตือน' })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(sw)
    expect(setNotifyEmail).toHaveBeenCalledWith('u1', false)
    expect(await screen.findByText('ปิดรับอีเมลแจ้งเตือนแล้ว')).toBeInTheDocument()
  })

  it('a switch stays usable while it saves, so the keyboard keeps its place, and saves once', async () => {
    let done = (_: { ok: true; data: undefined }) => {}
    vi.mocked(setNotifyEmail).mockReturnValue(new Promise((r) => { done = r }))
    renderPage()
    const sw = screen.getByRole('switch', { name: 'รับอีเมลแจ้งเตือน' })
    await userEvent.click(sw)
    expect(sw).toHaveAttribute('aria-busy', 'true')
    expect(sw).toBeEnabled() // a browser drops the focus of a disabled button
    await userEvent.click(sw)
    expect(setNotifyEmail).toHaveBeenCalledTimes(1)
    done({ ok: true, data: undefined })
    expect(await screen.findByText('ปิดรับอีเมลแจ้งเตือนแล้ว')).toBeInTheDocument()
  })

  it('email toggle failure is reported, never silent', async () => {
    vi.mocked(setNotifyEmail).mockResolvedValue({ ok: false, code: 'network_error' })
    renderPage()
    await userEvent.click(screen.getByRole('switch', { name: 'รับอีเมลแจ้งเตือน' }))
    expect(await screen.findByText('เชื่อมต่อไม่สำเร็จ')).toBeInTheDocument()
  })

  it('sign out everywhere asks first, then goes home', async () => {
    vi.mocked(signOutEverywhere).mockResolvedValue({ ok: true, data: undefined })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'ออกจากระบบทุกอุปกรณ์' }))
    expect(signOutEverywhere).not.toHaveBeenCalled()
    const dlg = screen.getByRole('dialog', { name: 'ต้องการออกจากระบบทุกอุปกรณ์หรือไม่' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'ออกจากระบบทุกอุปกรณ์' }))
    expect(signOutEverywhere).toHaveBeenCalled()
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
    expect(await screen.findByText('ออกจากระบบทุกอุปกรณ์แล้ว')).toBeInTheDocument()
  })

  it('export downloads a JSON file of my data', async () => {
    const data = { exported_at: 'x', profile: { id: 'u1' }, portfolio_items: [], certificates: [], memberships: [], notifications: [] }
    vi.mocked(exportMyData).mockResolvedValue({ ok: true, data })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'ดาวน์โหลดข้อมูลของฉัน' }))
    expect(exportMyData).toHaveBeenCalledWith('u1')
    expect(downloadJson).toHaveBeenCalledWith(expect.stringMatching(/^certchain-my-data-\d{4}-\d{2}-\d{2}\.json$/), data)
    expect(await screen.findByText('ดาวน์โหลดข้อมูลของฉันแล้ว')).toBeInTheDocument()
  })

  it('delete: typed email, reauth, API, then sign out and go home', async () => {
    vi.mocked(deleteMyAccount).mockResolvedValue({ ok: true, data: { user_id: 'u1', deleted: true } })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'ลบบัญชี' }))
    const dlg = screen.getByRole('dialog', { name: 'ต้องการลบบัญชีหรือไม่' })
    expect(dlg).toHaveTextContent('การลบบัญชีย้อนกลับเองไม่ได้')
    expect(dlg).toHaveTextContent('เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วยังตรวจสอบได้ตามปกติ')
    const confirm = within(dlg).getByRole('button', { name: 'ลบบัญชี' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dlg).getByLabelText('พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน'), 'someone@else.com')
    expect(confirm).toBeDisabled()
    await userEvent.clear(within(dlg).getByLabelText('พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน'))
    await userEvent.type(within(dlg).getByLabelText('พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน'), 'SomYing@example.com')
    await userEvent.click(confirm)
    expect(ensure).toHaveBeenCalled()
    expect(deleteMyAccount).toHaveBeenCalledWith('SomYing@example.com')
    expect(signOut).toHaveBeenCalled()
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
    expect(await screen.findByText('ลบบัญชีเรียบร้อย ระบบออกจากระบบให้แล้ว')).toBeInTheDocument()
  })

  it('delete: cancelled reauth stops before the API', async () => {
    ensure.mockResolvedValue(false)
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'ลบบัญชี' }))
    const dlg = screen.getByRole('dialog', { name: 'ต้องการลบบัญชีหรือไม่' })
    await userEvent.type(within(dlg).getByLabelText('พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน'), EMAIL)
    await userEvent.click(within(dlg).getByRole('button', { name: 'ลบบัญชี' }))
    expect(deleteMyAccount).not.toHaveBeenCalled()
    expect(within(dlg).getByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
  })

  it('delete refused by the server: clear message, still signed in', async () => {
    vi.mocked(deleteMyAccount).mockResolvedValue({ ok: false, code: 'institution_has_members' })
    renderPage({ p: profile({ role: 'institution_admin' }) })
    await userEvent.click(screen.getByRole('button', { name: 'ลบบัญชี' }))
    const dlg = screen.getByRole('dialog', { name: 'ต้องการลบบัญชีหรือไม่' })
    await userEvent.type(within(dlg).getByLabelText('พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน'), EMAIL)
    await userEvent.click(within(dlg).getByRole('button', { name: 'ลบบัญชี' }))
    expect(await screen.findByText('ยังลบบัญชีไม่ได้ เพราะสถาบันยังมีสมาชิก')).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'ตั้งค่า' })).toBeInTheDocument()
  })
})
