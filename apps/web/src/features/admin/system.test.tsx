import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { msgOf } from '../../lib/messages'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { sendSepoliaEth } from '../../lib/wallet'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { getSystemStatus, type SystemStatus } from '../../services/logs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { AdminsPage } from './AdminsPage'
import { GasTopUp } from './GasTopUp'
import { SystemPage } from './SystemPage'

vi.mock('../../services/admin', async (orig) => ({ ...(await orig<typeof import('../../services/admin')>()), listStaff: vi.fn(), managePlatformAdmin: vi.fn() }))
vi.mock('../../services/logs', () => ({ getSystemStatus: vi.fn() }))
vi.mock('../../lib/notify', async (orig) => ({ ...(await orig<typeof import('../../lib/notify')>()), notifyResult: vi.fn(), notifySuccess: vi.fn() }))
vi.mock('../../lib/wallet', () => ({ browserWallet: () => ({}), sendSepoliaEth: vi.fn() })) // no transaction leaves a test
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
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { unmount } = render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[at]}>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return { qc, unmount }
}

/**
 * jsdom has no showModal. This one does what a browser does with the focus: while a dialog is modal nothing outside it can take the focus,
 * and close() gives the focus back to where it was.
 */
function nativeDialog() {
  const focus = HTMLElement.prototype.focus
  const from = new WeakMap<HTMLDialogElement, Element | null>()
  beforeAll(() => {
    HTMLElement.prototype.focus = function (o?: FocusOptions) {
      const modal = document.querySelector('dialog[open]')
      if (!modal || modal.contains(this)) focus.call(this, o)
    }
    HTMLDialogElement.prototype.showModal = function () {
      from.set(this, document.activeElement)
      this.setAttribute('open', '')
      this.querySelector('button')?.focus()
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
      const back = from.get(this)
      if (back instanceof HTMLElement && back.isConnected) back.focus()
    }
  })
  afterAll(() => {
    HTMLElement.prototype.focus = focus
    delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal
    delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).close
  })
}

const heading = () => screen.getByRole('heading', { level: 1 })
const askRemove = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' }))
  return within(screen.getByRole('dialog', { name: 'ต้องการถอดเจ้าหน้าที่ระบบหรือไม่' }))
}
const removedOk = { ok: true as const, data: { user_id: 'siri', role: 'learner' as const, invited: false } }

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listStaff).mockResolvedValue([me, other, siri])
  vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status() })
})

describe('/admin/admins', () => {
  nativeDialog()

  it('a removal that worked keeps the row away when the list cannot be read again, and names the person', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockRejectedValue(new Error('offline')); return removedOk })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText('ศิรินทร์ บุญมา')).not.toBeInTheDocument()
    expect(notifySuccess).toHaveBeenCalledWith('ถอดเจ้าหน้าที่ระบบแล้ว', 'ศิรินทร์ บุญมา')
    expect(heading()).toHaveFocus()
  })

  it('after a failure the list is read again; while the person is still in it the question stays', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    const box = await askRemove(user)
    await user.click(box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    expect(await box.findByText(msgOf('network_error').title)).toBeInTheDocument()
    await waitFor(() => expect(listStaff).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(notifyResult).not.toHaveBeenCalled()
    // Its error does not follow into the other dialog.
    await user.click(box.getByRole('button', { name: 'ยกเลิก' }))
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a lost reply or somebody else removed the person: the question closes without claiming a failure', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockResolvedValue([me, other]); return { ok: false, code: 'network_error' } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(notifyResult).toHaveBeenCalledWith({ ok: false, code: 'network_error' }, '', '“ศิรินทร์ บุญมา”')
    expect(heading()).toHaveFocus()
  })

  it('a question about somebody who is no longer staff closes, but not while the identity is being checked', async () => {
    let answer!: (ok: boolean) => void
    ensure.mockImplementation(() => new Promise<boolean>((r) => { answer = r }))
    const user = userEvent.setup()
    const { qc } = wrap(<AdminsPage />)
    await user.click((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    vi.mocked(listStaff).mockResolvedValue([me, other])
    await act(() => qc.invalidateQueries({ queryKey: ['admin-staff'] }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await act(async () => answer(false))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(managePlatformAdmin).not.toHaveBeenCalled()
    expect(heading()).toHaveFocus()
  })

  it('a list that cannot be read again says so, and stays', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockRejectedValue(new Error('offline')); return { ok: true, data: { user_id: 'n', role: 'platform_admin', invited: false } } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'new@x.th{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(msgOf('network_error').title)
    expect(within(screen.getByRole('list', { name: 'เจ้าหน้าที่ระบบ' })).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })

  it('a mistyped address is answered at once: no identity check, nothing sent', async () => {
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'somchai{Enter}')
    expect(await screen.findByText(msgOf('invalid_email').title)).toBeInTheDocument()
    expect(ensure).not.toHaveBeenCalled()
    expect(managePlatformAdmin).not.toHaveBeenCalled()
  })

  it('the focus goes to the heading when the row goes away after the question was closed', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    const { qc } = wrap(<AdminsPage />)
    const box = await askRemove(user)
    await user.click(box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    await box.findByRole('alert')
    await user.click(box.getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.getByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' })).toHaveFocus()
    vi.mocked(listStaff).mockResolvedValue([me, other])
    await act(() => qc.invalidateQueries({ queryKey: ['admin-staff'] }))
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it.each([
    ['a removal', 'ถอดเจ้าหน้าที่ระบบ “ศิรินทร์ บุญมา” ไม่สำเร็จ'],
    ['an addition', 'เพิ่มเจ้าหน้าที่ระบบ “new@x.th” ไม่สำเร็จ'],
  ])('%s that fails after the page is left is told as a notice', async (what, detail) => {
    let answer!: () => void
    vi.mocked(managePlatformAdmin).mockImplementation(() => new Promise((r) => { answer = () => r({ ok: false, code: 'network_error' }) }))
    const user = userEvent.setup()
    const { unmount } = wrap(<AdminsPage />)
    if (what === 'a removal') await user.click((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    else {
      await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
      await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'new@x.th{Enter}')
    }
    unmount()
    await act(async () => answer())
    expect(notifyResult).toHaveBeenCalledWith({ ok: false, code: 'network_error' }, '', detail)
  })

  it('an identity check that is refused keeps the question and sends nothing', async () => {
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    const box = await askRemove(user)
    await user.click(box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    expect(await box.findByText(msgOf('reauth_required').title)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'ต้องการถอดเจ้าหน้าที่ระบบหรือไม่' })).toBeInTheDocument()
    expect(managePlatformAdmin).not.toHaveBeenCalled()
  })

  it.each(['a removal', 'an addition'])('after %s the requests are read again too', async (what) => {
    vi.mocked(managePlatformAdmin).mockResolvedValue(removedOk)
    const user = userEvent.setup()
    const { qc } = wrap(<AdminsPage />)
    qc.setQueryData(['admin-requests', 'member'], { reqs: [], full: false })
    if (what === 'a removal') await user.click((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    else {
      await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
      await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'new@x.th{Enter}')
    }
    await waitFor(() => expect(qc.getQueryState(['admin-requests', 'member'])?.isInvalidated).toBe(true))
  })

  it.each(['a removal', 'an addition'])('%s whose question is closed during the identity check is not sent', async (what) => {
    let answer!: (ok: boolean) => void
    ensure.mockImplementationOnce(() => new Promise<boolean>((r) => { answer = r }))
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    if (what === 'a removal') {
      const box = await askRemove(user)
      const yes = box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' })
      await user.click(yes)
      expect(yes).toHaveAttribute('aria-busy', 'true')
      await user.click(box.getByRole('button', { name: 'ยกเลิก' }))
      expect((await askRemove(user)).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' })).toBeEnabled()
    } else {
      await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
      const box = within(screen.getByRole('dialog'))
      await user.type(box.getByRole('textbox', { name: 'อีเมล' }), 'new@x.th{Enter}')
      expect(box.getByRole('button', { name: /เพิ่มเจ้าหน้าที่ระบบ/ })).toHaveAttribute('aria-busy', 'true')
      await user.click(box.getByRole('button', { name: 'ปิด' }))
    }
    await act(async () => answer(true))
    expect(managePlatformAdmin).not.toHaveBeenCalled()
  })

  it('names the e-mail address after an addition', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: true, data: { user_id: 'n', role: 'platform_admin', invited: true } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'new@x.th{Enter}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(notifySuccess).toHaveBeenCalledWith('เพิ่มเจ้าหน้าที่ระบบแล้ว และส่งอีเมลตั้งรหัสผ่านให้แล้ว', 'new@x.th')
  })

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
    expect(box.getByText(/บทบาทจะกลับเป็น “ผู้ใช้ทั่วไป\/นักเรียน”/)).toBeInTheDocument()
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
    await waitFor(() => expect(listStaff).toHaveBeenCalledTimes(2))
  })
})

describe('/admin/system', () => {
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

  it('a later check that failed stands above the older numbers, which keep their time', async () => {
    const user = userEvent.setup()
    wrap(<SystemPage />)
    const at = (await screen.findByText(/^ตรวจล่าสุด /)).textContent
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: false, code: 'network_error' })
    await user.click(screen.getByRole('button', { name: 'ตรวจอีกครั้ง' }))
    const alert = await screen.findByRole('alert')
    expect(alert.compareDocumentPosition(screen.getByText('0.0412')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText(/^ตรวจล่าสุด /)).toHaveTextContent(at!)
  })
})

describe('the read after a top-up', () => {
  afterEach(() => { vi.useRealTimers() })

  const topUp = async () => {
    vi.mocked(sendSepoliaEth).mockResolvedValue({ ok: true, hash: '0xfeed' })
    const onSent = vi.fn()
    const view = render(<GasTopUp address="0xab12" onSent={onSent} />)
    vi.useFakeTimers()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'เติมจาก MetaMask' })) })
    expect(sendSepoliaEth).toHaveBeenCalledWith('0xab12', '0.05')
    return { onSent, unmount: view.unmount }
  }

  it('comes 20 seconds later', async () => {
    const { onSent } = await topUp()
    act(() => { vi.advanceTimersByTime(20_000) })
    expect(onSent).toHaveBeenCalledOnce()
  })

  it('does not come once the page is left', async () => {
    const { onSent, unmount } = await topUp()
    unmount()
    act(() => { vi.advanceTimersByTime(20_000) })
    expect(onSent).not.toHaveBeenCalled()
  })
})
