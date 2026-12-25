import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { Toaster } from '../../components/ui/Toaster'
import { lastSeen, memberStatus } from '../../lib/memberStatus'
import { dismissToast, subscribeToasts } from '../../lib/notify'
import { getUser, institutionCounts, listInstitutionsForAdmin, listUsers, manageUser, setInstitutionApproval, setUserSuspended, stillWaiting, type AdminInstitution, type AdminUser } from '../../services/admin'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { InstitutionsPage } from './InstitutionsPage'
import { adminStatusLabel } from './status'
import { UsersPage } from './UsersPage'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), institutionCounts: vi.fn(), setInstitutionApproval: vi.fn(), stillWaiting: vi.fn(),
  listUsers: vi.fn(), getUser: vi.fn(), manageUser: vi.fn(), setUserSuspended: vi.fn(),
}))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const member = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'abcdef12-0000-4000-8000-000000000001', name: 'ธนกร ศรีวัฒน์', email: 't@x.th', role: 'learner', is_active: true,
  created_at: '2026-11-01T00:00:00Z', last_seen_at: null, avatar_url: null, verified_at: null, university: 'ม.ตัวอย่าง', ...over,
})
const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example',
  status: 'approved', created_at: '2026-10-18T00:00:00Z', approved_at: '2026-10-20T00:00:00Z', wallet_address: '0x1', request: null, ...over,
})

let client: QueryClient
function wrap(at: string, role: Profile['role'] = 'platform_admin') {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role } as Profile, memberships: [], otpVerified: true, loading: false }
  const router = createMemoryRouter([
    { path: '/admin/users', element: <><UsersPage /><Toaster /></> }, { path: '/admin/institutions', element: <><InstitutionsPage /><Toaster /></> }, { path: '/admin/requests', element: <p>คำขอ</p> },
  ], { initialEntries: [at] })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}
type User = ReturnType<typeof userEvent.setup>
const press = (user: User, name: string | RegExp) => screen.findByRole('button', { name }).then((b) => user.click(b))
const panel = (name: string) => screen.findByRole('dialog', { name }).then((d) => within(d))
/** The list and the panel read the same accounts. */
const people = (...rows: AdminUser[]) => {
  vi.mocked(listUsers).mockImplementation(async ({ page }) => ({ rows, total: rows.length, page }))
  vi.mocked(getUser).mockImplementation(async (id) => rows.find((u) => u.id === id) ?? null)
}

beforeEach(() => {
  subscribeToasts((all) => all.forEach((t) => dismissToast(t.id)))() // the store outlives a test
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(institutionCounts).mockResolvedValue({ certificates: 182, members: 64 })
})

describe('where an account stands', () => {
  it('the first rule that fits', () => {
    expect(memberStatus({ is_active: false, role: 'learner', verified_at: 'x' })).toBe('suspended')
    expect(memberStatus({ is_active: true, role: 'educator', verified_at: 'x', verification_rejected_at: 'x' })).toBe('verified')
    expect(memberStatus({ is_active: true, role: 'learner', verification_rejected_at: 'x' })).toBe('rejected')
    expect(memberStatus({ is_active: true, role: 'learner' })).toBe('pending')
    expect(memberStatus({ is_active: true, role: 'institution_admin' })).toBeNull()
  })
  it('when it was last used', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(lastSeen(null, now)).toBe('ยังไม่เคยใช้งาน')
    expect(lastSeen('2026-12-25T11:58:00Z', now)).toBe('ออนไลน์')
    expect(lastSeen('2026-12-25T10:00:00Z', now)).toContain('2 ชั่วโมง')
    expect(lastSeen('2026-12-24T11:00:00Z', now)).toBe('เมื่อวาน')
    expect(lastSeen('2026-12-10T11:00:00Z', now)).toContain('2569')
  })
  it('an institution that was refused at the start is not one whose status was taken away', () => {
    expect(adminStatusLabel({ status: 'suspended', approved_at: null })).toBe('ไม่อนุมัติ')
    expect(adminStatusLabel({ status: 'suspended', approved_at: '2026-10-01T00:00:00Z' })).toBe('ยกเลิกสถานะแล้ว')
  })
})

describe('/admin/users (book figs 41–44)', () => {
  it('reads one page from the database, by what the address says', async () => {
    vi.mocked(listUsers).mockImplementation(async ({ page }) => ({ rows: [member()], total: 1290, page }))
    const user = userEvent.setup()
    const router = wrap('/admin/users?q=ธนกร&role=learner&status=pending&page=3')
    expect(await screen.findByText('หน้า 3 จาก 52 · 1,290 คน')).toBeInTheDocument()
    expect(listUsers).toHaveBeenCalledWith({ search: 'ธนกร', role: 'learner', status: 'pending', page: 2 })
    await press(user, 'ถัดไป')
    expect(await screen.findByText('หน้า 4 จาก 52 · 1,290 คน')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('สถานะ'), 'ผ่านการยืนยัน')
    expect(await screen.findByText('หน้า 1 จาก 52 · 1,290 คน')).toBeInTheDocument() // another list starts at its first page
    expect(new URLSearchParams(router.state.location.search).get('page')).toBeNull()
  })

  it('waits for the end of the word before it asks the database', async () => {
    people(member())
    const user = userEvent.setup()
    wrap('/admin/users')
    await screen.findByRole('table')
    await user.type(screen.getByLabelText('ค้นหา'), 'ธนกร')
    await waitFor(() => expect(listUsers).toHaveBeenLastCalledWith({ search: 'ธนกร', role: '', status: '', page: 0 }))
    expect(listUsers).toHaveBeenCalledTimes(2)
  })

  it('nothing found is not an empty system, and one press clears what was asked', async () => {
    vi.mocked(listUsers).mockImplementation(async ({ search }) => (search ? { rows: [], total: 0, page: 0 } : { rows: [member()], total: 1, page: 0 }))
    const user = userEvent.setup()
    wrap('/admin/users?q=xyz')
    expect(await screen.findByText('ไม่พบสมาชิกที่ตรงกับเงื่อนไข')).toBeInTheDocument()
    await press(user, 'ล้างการค้นหา')
    expect(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeInTheDocument()
  })

  it('a list that did not load can be tried again', async () => {
    vi.mocked(listUsers).mockRejectedValueOnce(new Error('network_error')).mockResolvedValue({ rows: [member()], total: 1, page: 0 })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ลองอีกครั้ง')
    expect(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeInTheDocument()
  })

  it('confirms a member in the panel, which then shows the new state', async () => {
    const m = member()
    people(m)
    vi.mocked(manageUser).mockImplementation(async () => { m.verified_at = '2026-12-25T00:00:00Z'; m.verified_by_label = 'ปกรณ์'; people({ ...m }); return { ok: true, data: { user_id: m.id } } })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    expect(box.getByText('000001')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: m.id, approve: true })
    expect(await box.findByText(/ยืนยันโดย ปกรณ์/)).toBeInTheDocument()
    expect(box.queryByRole('button', { name: 'ยืนยันสถานะ' })).toBeNull()
  })

  it('ระงับบัญชี sends the reason; without identity nothing is sent', async () => {
    people(member())
    vi.mocked(setUserSuspended).mockResolvedValue({ ok: true, data: { user_id: member().id, is_active: false } })
    ensure.mockResolvedValueOnce(false)
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.type(box.getByLabelText('เหตุผล (ไม่บังคับ)'), 'บัญชีซ้ำ')
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(await box.findByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
    expect(setUserSuspended).not.toHaveBeenCalled()
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(setUserSuspended).toHaveBeenCalledWith(member().id, true, 'บัญชีซ้ำ')
  })

  it('ลบบัญชี: the panel closes and the focus goes to the page heading', async () => {
    people(member())
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: member().id } })
    const user = userEvent.setup()
    const router = wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ลบบัญชี' }))
    expect(box.getByText(/บัญชีจะเข้าสู่ระบบไม่ได้อีก/)).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ลบบัญชี' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'delete', user_id: member().id })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a panel that was closed before the reply is not closed a second time', async () => {
    const all = [member(), member({ id: 'm2', name: 'ศิรินทร์ บุญมา' })]
    people(...all)
    let done = () => {}
    vi.mocked(manageUser).mockReturnValue(new Promise((r) => { done = () => { people(all[1]!); r({ ok: true, data: { user_id: all[0]!.id } }) } }))
    const user = userEvent.setup()
    const router = wrap('/admin/requests')
    await act(async () => { await router.navigate('/admin/users') })
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ลบบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ลบบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ปิด' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await press(user, 'ศิรินทร์ บุญมา')
    await act(async () => done())
    await waitFor(() => expect(screen.queryByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeNull())
    expect(router.state.location.search).toBe('?id=m2')
    expect(await panel('ศิรินทร์ บุญมา')).toBeTruthy()
  })

  it('a second press on the same name opens nothing more', async () => {
    people(member())
    const user = userEvent.setup()
    const router = wrap('/admin/users')
    await user.dblClick(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' }))
    await user.click((await panel('ธนกร ศรีวัฒน์')).getByRole('button', { name: 'ปิด' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never says that there is nobody while another list is on its way', async () => {
    let done = () => {}
    vi.mocked(listUsers).mockImplementation(({ search }) => search
      ? Promise.resolve({ rows: [], total: 0, page: 0 })
      : new Promise((r) => { done = () => r({ rows: [member()], total: 1, page: 0 }) }))
    const user = userEvent.setup()
    wrap('/admin/users?q=xyz')
    await screen.findByText('ไม่พบสมาชิกที่ตรงกับเงื่อนไข')
    await user.clear(screen.getByLabelText('ค้นหา'))
    expect(screen.queryByText('ยังไม่มีสมาชิกในระบบ')).toBeNull() // the search has not been sent yet
    await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('ยังไม่มีสมาชิกในระบบ')).toBeNull()
    await act(async () => done())
    expect(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeInTheDocument()
  })

  it('a refresh that fails keeps the table', async () => {
    people(member())
    wrap('/admin/users')
    await screen.findByRole('table')
    vi.mocked(listUsers).mockRejectedValue(new Error('network_error'))
    await act(async () => { await client.refetchQueries({ queryKey: ['admin-users'] }); await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('a waiting member somebody answered in the meantime is not answered again', async () => {
    people(member())
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(manageUser).not.toHaveBeenCalled()
  })

  it('one that was refused before can still be confirmed', async () => {
    people(member({ verification_rejected_at: '2026-12-01T00:00:00Z' }))
    vi.mocked(stillWaiting).mockResolvedValue(false)
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: member().id } })
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: member().id, approve: true })
  })

  it('never offers to suspend or delete yourself, a super admin, or (to staff) other staff', async () => {
    const rows = [member({ id: 'staff', name: 'ตัวฉัน', role: 'platform_admin' }), member({ id: 's2', name: 'ผู้ดูแลสูงสุด', role: 'super_admin' }), member({ id: 's3', name: 'เจ้าหน้าที่อีกคน', role: 'platform_admin' })]
    people(...rows)
    const router = wrap('/admin/users?id=staff')
    for (const u of rows) {
      await router.navigate(`/admin/users?id=${u.id}`)
      const box = await panel(u.name)
      expect(await box.findByText('ยังไม่ผ่านการยืนยัน')).toBeInTheDocument()
      expect(box.queryByRole('button', { name: /ลบบัญชี|ระงับบัญชี/ })).toBeNull()
    }
  })

  it('an address of an account that is not there says so', async () => {
    people(member())
    wrap('/admin/users?id=gone')
    expect(await (await panel('ข้อมูลสมาชิก')).findByText(/ไม่พบบัญชีนี้/)).toBeInTheDocument()
  })
})

describe('/admin/institutions (book figs 37–40)', () => {
  const all = [
    inst(), inst({ id: 'i2', name: 'ศูนย์ฝึกอบรม', website: null, contact_email: 'info@train.example', status: 'pending', approved_at: null, wallet_address: null, request: { id: 'r2', created_at: '2026-12-20T00:00:00Z' } }),
    inst({ id: 'i3', name: 'สถาบันภาษา', status: 'suspended', approved_at: null }), inst({ id: 'i4', name: 'สถาบันอาชีพ', status: 'suspended' }),
  ]
  it('reads them once; the filter and the search work on all of them, with counts', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    const user = userEvent.setup()
    const router = wrap('/admin/institutions')
    expect(await screen.findByText('4 แห่ง')).toBeInTheDocument()
    const chips = within(screen.getByRole('group', { name: 'กรองตามสถานะ' }))
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด4', 'ผ่านการยืนยัน1', 'รอการยืนยัน1', 'ยกเลิกสถานะแล้ว2'])
    await user.click(chips.getByRole('button', { name: /ยกเลิกสถานะแล้ว/ }))
    expect(within(screen.getByRole('table')).getByText('ไม่อนุมัติ')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?status=suspended')
    await user.click(chips.getByRole('button', { name: /ทั้งหมด/ }))
    await user.type(screen.getByLabelText('ค้นหา'), 'train.example')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2) // the heads, and the one that fits
    expect(listInstitutionsForAdmin).toHaveBeenCalledTimes(1)
  })

  it('ยกเลิกสถานะ says what it does to the certificates, needs a reason and sends approve: false', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: '0x2' } })
    const user = userEvent.setup()
    wrap('/admin/institutions')
    await press(user, 'โรงเรียนตัวอย่างวิทยา')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    expect(await box.findByText('182')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(box.getByText(/จะแสดงเป็น "ถูกเพิกถอน"/)).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(box.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    await user.type(box.getByLabelText('เหตุผล'), 'ออกเกียรติบัตรไม่ตรงความจริง')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ออกเกียรติบัตรไม่ตรงความจริง')
  })

  it('one that never got its right on the blockchain is confirmed again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ wallet_address: null })])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x3' } })
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    expect(box.getByText(/ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน/)).toBeInTheDocument()
    expect(box.getByRole('button', { name: 'ยกเลิกสถานะ' })).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
  })

  it('one that waits can be confirmed here unless somebody answered; refusing is done on its request', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i2')
    const box = await panel('ศูนย์ฝึกอบรม')
    expect(box.getByRole('link', { name: 'เปิดคำขอของสถาบันนี้' })).toHaveAttribute('href', '/admin/requests?tab=inst&id=i2')
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })
})
