import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { msgOf } from '../../lib/messages'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { getSystemStatus, type SystemStatus } from '../../services/logs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { AdminsPage } from './AdminsPage'
import { SystemPage } from './SystemPage'

vi.mock('../../services/admin', async (orig) => ({ ...(await orig<typeof import('../../services/admin')>()), listStaff: vi.fn(), managePlatformAdmin: vi.fn() }))
vi.mock('../../services/logs', () => ({ getSystemStatus: vi.fn() }))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:,' } }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const person = (id: string, name: string, role: AdminUser['role']): AdminUser => ({ id, name, email: `${id}@x.th`, role, is_active: true, created_at: '2026-11-01T00:00:00Z', last_seen_at: null, avatar_url: null, verified_at: null, university: null })
const me = person('me', 'ปวีณา ตัวอย่าง', 'super_admin'), siri = person('siri', 'ศิรินทร์ บุญมา', 'platform_admin'), other = person('top', 'อภิญญา ทองคำ', 'super_admin')
const status = (over: Partial<SystemStatus> = {}): SystemStatus => ({
  network: 'sepolia', contract_address: '0xc0de', wallet_address: '0xab12', balance_eth: '0.0412', issues_left: 14, block: 7712345, chain: { ok: true, ms: 212 }, ipfs: { ok: true, ms: 640 }, checked_at: '2026-12-25T11:28:00Z', ...over,
})

function wrap(el: ReactNode, at = '/') {
  const auth: AuthState = { session: { user: { id: 'me' } } as Session, profile: { id: 'me', role: 'super_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[at]}>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listStaff).mockResolvedValue([me, other, siri])
  vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status() })
})

describe('/admin/admins', () => {
  it('lists the staff; nobody can remove themselves or a super admin', async () => {
    wrap(<AdminsPage />)
    const rows = within(await screen.findByRole('list', { name: 'เจ้าหน้าที่ระบบ' })).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('คุณ')
    expect(screen.getAllByRole('button', { name: /^ถอด/ })).toHaveLength(1)
    expect(within(rows[2]!).getByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' })).toBeInTheDocument()
  })

  it('asks before removing, says what happens to the account, and then puts the focus on the heading', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockResolvedValue([me, other]); return { ok: true, data: { user_id: 'siri', role: 'learner', invited: false } } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(await screen.findByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' }))
    const box = within(screen.getByRole('dialog', { name: 'ต้องการถอดเจ้าหน้าที่ระบบหรือไม่' }))
    expect(box.getByText('siri@x.th')).toBeInTheDocument()
    expect(box.getByText(/บทบาทจะกลับเป็น "ผู้ใช้ทั่วไป\/นักเรียน"/)).toBeInTheDocument()
    expect(ensure).not.toHaveBeenCalled()
    await user.click(box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(managePlatformAdmin).toHaveBeenCalledWith('remove', 'siri@x.th')
    expect(screen.queryByText('ศิรินทร์ บุญมา')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'เจ้าหน้าที่ระบบ' })).toHaveFocus()
  })

  it('adding that fails keeps the panel and the e-mail', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: false, code: 'admin_is_super' })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    const box = within(screen.getByRole('dialog', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(box.getByRole('textbox', { name: 'อีเมล' }), ' top@x.th {Enter}')
    expect(await box.findByText(msgOf('admin_is_super').title)).toBeInTheDocument()
    expect(managePlatformAdmin).toHaveBeenCalledWith('add', 'top@x.th')
    expect(box.getByRole('textbox', { name: 'อีเมล' })).toHaveValue('top@x.th')
  })
})

describe('/admin/admins: what can go wrong', () => {
  const removal = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' }))
    return within(screen.getByRole('dialog', { name: 'ต้องการถอดเจ้าหน้าที่ระบบหรือไม่' }))
  }
  const YES = { name: /ถอดเจ้าหน้าที่ระบบ/ }

  it('a removal that fails, or an identity check that was cancelled: the question stays and says why', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: false, code: 'network_error' })
    ensure.mockResolvedValueOnce(false)
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    const box = await removal(user)
    await user.click(box.getByRole('button', YES))
    expect(await box.findByText(msgOf('reauth_required').title)).toBeInTheDocument()
    expect(managePlatformAdmin).not.toHaveBeenCalled()
    await waitFor(() => expect(box.getByRole('button', YES)).toBeEnabled())
    await user.click(box.getByRole('button', YES))
    expect(await box.findByText(msgOf('network_error').title)).toBeInTheDocument()
    expect(box.getByRole('button', YES)).toBeEnabled()
    expect(screen.getByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' })).toBeInTheDocument()
  })

  it('a double click sends once, and there is no way to cancel while the identity is checked', async () => {
    let confirm = (_ok: boolean) => {}
    ensure.mockImplementation(() => new Promise((r) => { confirm = r }))
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: true, data: { user_id: 'siri', role: 'learner', invited: false } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    const box = await removal(user)
    await user.dblClick(box.getByRole('button', YES))
    expect(ensure).toHaveBeenCalledOnce()
    expect(box.getByRole('button', { name: 'ยกเลิก' })).toBeDisabled()
    await act(async () => confirm(true))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(managePlatformAdmin).toHaveBeenCalledOnce()
  })

  it('something that is not an e-mail address goes nowhere', async () => {
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    const box = within(screen.getByRole('dialog', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(box.getByRole('textbox', { name: 'อีเมล' }), 'top@x{Enter}')
    expect(await box.findByText(msgOf('invalid_email').title)).toBeInTheDocument()
    expect(ensure).not.toHaveBeenCalled()
    expect(managePlatformAdmin).not.toHaveBeenCalled()
  })

  it('a list that cannot be read again after a change keeps its rows and says so', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockRejectedValue(new Error('x')); return { ok: true, data: { user_id: 'siri', role: 'learner', invited: false } } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    const box = await removal(user)
    await user.click(box.getByRole('button', YES))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('alert')).toHaveTextContent(msgOf('network_error').title)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    vi.mocked(listStaff).mockResolvedValue([me, other])
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('/admin/system', () => {
  it('the wallet is not marked as fine while it is not known for how many certificates it lasts', async () => {
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status({ issues_left: null }) })
    wrap(<SystemPage />)
    const tile = (await screen.findByText('ยังคำนวณจำนวนใบไม่ได้')).parentElement!
    expect(tile.querySelector('.text-seal')).toBeNull()
    expect(tile.querySelector('.text-amber')).not.toBeNull()
  })

  it('trying again without luck: the message stays where it is and the button keeps the focus', async () => {
    let fail = () => {}
    vi.mocked(getSystemStatus).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockImplementation(() => new Promise((r) => { fail = () => r({ ok: false, code: 'network_error' }) }))
    const user = userEvent.setup()
    wrap(<SystemPage />)
    const said = await screen.findByRole('alert')
    const button = screen.getByRole('button', { name: 'ลองอีกครั้ง' })
    await user.click(button)
    await waitFor(() => expect(getSystemStatus).toHaveBeenCalledTimes(2))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('alert')).toBe(said)
    await act(async () => fail())
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.getByRole('alert')).toBe(said)
    expect(button).toHaveFocus()
  })

  it('says what works and what needs care, in words', async () => {
    wrap(<SystemPage />)
    expect(await screen.findByText('พอออกเกียรติบัตรอีกประมาณ 14 ใบ ควรเติมค่าแก๊ส')).toBeInTheDocument()
    expect(screen.getByText('0.0412')).toBeInTheDocument()
    expect(screen.getByText('เชื่อมต่อได้ · บล็อกล่าสุด 7,712,345')).toBeInTheDocument()
    expect(screen.getByText(/^ตรวจล่าสุด \d\d:\d\d น\.$/)).toBeInTheDocument()
    expect(screen.getByText('รายละเอียดทางเทคนิค').closest('details')).not.toHaveAttribute('open')
  })

  it('a dash where there is no number, never a zero', async () => {
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status({ balance_eth: null, issues_left: null, block: null, chain: { ok: false, ms: 0 }, ipfs: { ok: false, ms: 0 } }) })
    wrap(<SystemPage />)
    expect(await screen.findByText('อ่านยอดไม่ได้')).toBeInTheDocument()
    expect(screen.getAllByText('เชื่อมต่อไม่ได้')).toHaveLength(2)
    expect(screen.getAllByText('—')).toHaveLength(3)
  })

  it('comes to the top-up part from the link in ภาพรวม', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    wrap(<SystemPage />, '/admin/system#gas')
    await screen.findByRole('region', { name: 'เติมค่าแก๊ส' })
    expect(scroll.mock.contexts[0]).toHaveAttribute('id', 'gas')
    for (const name of ['Google Cloud Web3', 'Alchemy', 'QuickNode', 'Sepolia PoW Faucet']) expect(screen.getByRole('link', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
  })

  it('a check that failed says so and can be repeated', async () => {
    vi.mocked(getSystemStatus).mockResolvedValueOnce({ ok: false, code: 'network_error' })
    wrap(<SystemPage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('0.0412')).toBeInTheDocument()
  })
})
