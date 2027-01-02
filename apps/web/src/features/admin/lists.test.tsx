import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { Toaster } from '../../components/ui/Toaster'
import { lastSeen, memberStatus } from '../../lib/memberStatus'
import { msgOf } from '../../lib/messages'
import { dismissToast, subscribeToasts } from '../../lib/notify'
import { getUser, institutionCounts, listInstitutionsForAdmin, listUsers, manageUser, setInstitutionApproval, setUserSuspended, stillWaiting, type AdminInstitution, type AdminUser } from '../../services/admin'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { InstitutionsPage } from './InstitutionsPage'
import { instStatusLabel } from '../../lib/labels'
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
  // Messages are kept outside React, and a failure stays until it is closed.
  let left: number[] = []
  subscribeToasts((all) => { left = all.map((t) => t.id) })()
  left.forEach(dismissToast)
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
    expect(instStatusLabel({ status: 'suspended', approved_at: null })).toBe('ไม่อนุมัติ')
    expect(instStatusLabel({ status: 'suspended', approved_at: '2026-10-01T00:00:00Z' })).toBe('ยกเลิกสถานะแล้ว')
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

  /** The panel is opened from the page, with another page before it in the history. */
  const openFromPage = async (user: User, page: string, name: string) => {
    const router = wrap('/admin/requests')
    await act(() => router.navigate(page))
    await press(user, name)
    return { router, box: await panel(name) }
  }
  /** A promise the test settles itself. */
  const held = <T,>() => {
    let done!: (v: T) => void
    return { promise: new Promise<T>((r) => { done = r }), done }
  }

  it.each([
    ['ยืนยันสถานะ', 'ยืนยัน', manageUser],
    ['ระงับบัญชี', 'ระงับบัญชี', setUserSuspended],
  ])('Back while the identity is checked for %s: nothing is sent', async (opener, yes, api) => {
    people(member())
    const check = held<boolean>()
    ensure.mockReturnValueOnce(check.promise)
    const user = userEvent.setup()
    const { router, box } = await openFromPage(user, '/admin/users', 'ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: opener }))
    await user.click(box.getByRole('button', { name: yes }))
    await act(() => router.navigate(-1))
    await act(async () => check.done(true))
    expect(api).not.toHaveBeenCalled()
  })

  it('Back while a deletion is being sent: the page stays, and says it was done', async () => {
    people(member())
    const sent = held<Awaited<ReturnType<typeof manageUser>>>()
    vi.mocked(manageUser).mockReturnValue(sent.promise)
    const user = userEvent.setup()
    const { router, box } = await openFromPage(user, '/admin/users', 'ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ลบบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ลบบัญชี' }))
    await act(() => router.navigate(-1))
    await act(async () => sent.done({ ok: true, data: { user_id: member().id } }))
    expect((await screen.findAllByText('ลบบัญชีแล้ว')).length).toBeGreaterThan(0)
    expect(router.state.location.pathname).toBe('/admin/users')
  })

  it('a list on the screen stays when reading it again fails', async () => {
    people(member())
    vi.mocked(manageUser).mockImplementation(async () => {
      vi.mocked(listUsers).mockRejectedValue(new Error('network_error'))
      return { ok: true, data: { user_id: member().id } }
    })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    await waitFor(() => expect(box.queryByRole('button', { name: 'ยกเลิก' })).toBeNull())
    expect(listUsers).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('table', { hidden: true })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'ลองอีกครั้ง', hidden: true })).toBeInTheDocument() // and it says so
  })

  it('an account that somebody else deleted: the panel says it is gone', async () => {
    people(member())
    vi.mocked(manageUser).mockImplementation(async () => { people(); return { ok: false, code: 'not_found' } })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText(/ไม่พบบัญชีนี้/)).toBeInTheDocument()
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
    expect(box.getByText(/จะแสดงเป็น “ถูกเพิกถอน”/)).toBeInTheDocument()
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

  it('Back while the identity is checked: the status is not changed', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    let done!: (v: boolean) => void
    ensure.mockReturnValueOnce(new Promise<boolean>((r) => { done = r }))
    const user = userEvent.setup()
    const router = wrap('/admin/requests')
    await act(() => router.navigate('/admin/institutions'))
    await press(user, 'โรงเรียนตัวอย่างวิทยา')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    await user.type(box.getByLabelText('เหตุผล'), 'ทดสอบ')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    await act(() => router.navigate(-1))
    await act(async () => done(true))
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })
})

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
const confirm = async (user: User, name: string) => {
  await press(user, name)
  const box = await panel(name)
  await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
  await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
  return box
}

describe('the focus after a panel, with a native dialog', () => {
  nativeDialog()

  /** A deleted account is gone from the list the next time it is read. */
  const deletable = (sent: Promise<void> = Promise.resolve()) => {
    people(member())
    vi.mocked(manageUser).mockImplementation(async () => { await sent; people(); return { ok: true, data: { user_id: member().id } } })
  }
  const askDelete = async (user: User) => {
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ลบบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ลบบัญชี' }))
  }

  it('a deletion: the page heading has it, also after the list was read again', async () => {
    deletable()
    const user = userEvent.setup()
    wrap('/admin/users')
    await askDelete(user)
    await screen.findByText('ยังไม่มีสมาชิกในระบบ')
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it('Back during a deletion: the page heading has it once the row is gone', async () => {
    let done!: () => void
    deletable(new Promise<void>((r) => { done = r }))
    const user = userEvent.setup()
    const router = wrap('/admin/users')
    await askDelete(user)
    await act(() => router.navigate(-1))
    await act(async () => done())
    await screen.findByText('ยังไม่มีสมาชิกในระบบ')
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it('a member confirmed out of a filtered list: closing the panel goes to the heading', async () => {
    let rows = [member()]
    vi.mocked(listUsers).mockImplementation(async ({ page }) => ({ rows, total: rows.length, page }))
    vi.mocked(getUser).mockImplementation(async () => member(rows.length ? {} : { verified_at: '2026-12-25T00:00:00Z' }))
    vi.mocked(manageUser).mockImplementation(async () => { rows = []; return { ok: true, data: { user_id: member().id } } })
    const user = userEvent.setup()
    wrap('/admin/users?status=pending')
    const box = await confirm(user, 'ธนกร ศรีวัฒน์')
    await screen.findByText('ไม่พบสมาชิกที่ตรงกับเงื่อนไข')
    await user.click(box.getByRole('button', { name: 'ปิด' }))
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it('an institution confirmed out of a filtered list: the same', async () => {
    const waiting = inst({ status: 'pending', approved_at: null, wallet_address: null })
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([waiting])
    vi.mocked(setInstitutionApproval).mockImplementation(async () => {
      vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
      return { ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x2' } }
    })
    const user = userEvent.setup()
    wrap('/admin/institutions?status=pending')
    const box = await confirm(user, waiting.name)
    await screen.findByText('ไม่พบสถาบันที่ตรงกับเงื่อนไข')
    await user.click(box.getByRole('button', { name: 'ปิด' }))
    await waitFor(() => expect(heading()).toHaveFocus())
  })
})

describe('what is on the screen is what is so', () => {
  it('no empty state while the list that was asked for is still being read', async () => {
    vi.mocked(listUsers).mockImplementation(({ search }) => (search ? Promise.resolve({ rows: [], total: 0, page: 0 }) : new Promise(() => {})))
    const user = userEvent.setup()
    wrap('/admin/users?q=xyz')
    await press(user, 'ล้างการค้นหา')
    await waitFor(() => expect(listUsers).toHaveBeenLastCalledWith({ search: '', role: '', status: '', page: 0 }))
    expect(screen.queryByText(/ยังไม่มีสมาชิกในระบบ|ไม่พบสมาชิก/)).toBeNull()
  })

  it('nor for a word that was not asked yet', async () => {
    vi.mocked(listUsers).mockResolvedValue({ rows: [], total: 0, page: 0 })
    const user = userEvent.setup()
    wrap('/admin/users')
    await screen.findByText('ยังไม่มีสมาชิกในระบบ')
    await user.type(screen.getByLabelText('ค้นหา'), 'ก')
    expect(screen.queryByText(/ยังไม่มีสมาชิกในระบบ|ไม่พบสมาชิก/)).toBeNull()
  })

  const held = <T,>() => {
    let done!: (v: T) => void
    return { promise: new Promise<T>((r) => { done = r }), done }
  }
  const notices = (text: string) => screen.queryAllByText(text).length
  /** A message with this title, whose own lines name `about`. */
  const told = (title: string, about: string) => screen.queryAllByText(title).some((p) => p.parentElement?.textContent?.includes(about))

  it.each([
    ['a success', { ok: true, data: { user_id: member().id, is_active: false } } as const, 'ระงับบัญชีแล้ว', 'ธนกร ศรีวัฒน์'],
    ['a failure', { ok: false, code: 'network_error' } as const, msgOf('network_error').title, 'ระงับบัญชี “ธนกร ศรีวัฒน์” ไม่สำเร็จ'],
  ])('%s that arrives after the panel was closed says whose it is', async (_, result, title, detail) => {
    people(member())
    const sent = held<Awaited<ReturnType<typeof setUserSuspended>>>()
    vi.mocked(setUserSuspended).mockReturnValue(sent.promise)
    const user = userEvent.setup()
    const router = wrap('/admin/requests')
    await act(() => router.navigate('/admin/users'))
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    await act(() => router.navigate(-1))
    await act(async () => sent.done(result))
    expect(told(title, detail)).toBe(true)
  })

  it.each([
    ['a success', { ok: true, data: { id: 'i1', status: 'suspended', tx_hash: '0x2' } } as const, 'ยกเลิกสถานะสถาบันแล้ว', 'โรงเรียนตัวอย่างวิทยา'],
    ['a failure', { ok: false, code: 'network_error' } as const, msgOf('network_error').title, 'ยกเลิกสถานะ “โรงเรียนตัวอย่างวิทยา” ไม่สำเร็จ'],
  ])('%s about an institution does too', async (_, result, title, detail) => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    const sent = held<Awaited<ReturnType<typeof setInstitutionApproval>>>()
    vi.mocked(setInstitutionApproval).mockReturnValue(sent.promise)
    const user = userEvent.setup()
    const router = wrap('/admin/requests')
    await act(() => router.navigate('/admin/institutions'))
    await press(user, 'โรงเรียนตัวอย่างวิทยา')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    await user.type(box.getByLabelText('เหตุผล'), 'ทดสอบ')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    await act(() => router.navigate(-1))
    await act(async () => sent.done(result))
    expect(told(title, detail)).toBe(true)
  })

  it.each(['network_error', 'not_found'])('after %s the institution is read again, and the question that no longer fits goes, told', async (code) => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockImplementation(async () => {
      vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ status: 'suspended' })])
      return { ok: false, code }
    })
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    await user.type(box.getByLabelText('เหตุผล'), 'ทดสอบ')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(await box.findByText('ยกเลิกสถานะแล้ว')).toBeInTheDocument()
    expect(box.queryByText('ต้องการยกเลิกสถานะหรือไม่')).toBeNull()
    expect(told(msgOf(code).title, '“โรงเรียนตัวอย่างวิทยา”')).toBe(true)
    expect(told(msgOf(code).title, '" ไม่สำเร็จ')).toBe(false)
  })

  it('after a failure from the API the account is read again', async () => {
    people(member())
    vi.mocked(setUserSuspended).mockImplementation(async () => { people(member({ is_active: false })); return { ok: false, code: 'network_error' } })
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(await box.findByRole('button', { name: 'คืนสถานะ' })).toBeInTheDocument()
    expect(notices(msgOf('network_error').title)).toBeGreaterThan(0)
  })

  it.each([
    ['ระงับบัญชี', { is_active: false }],
    ['คืนสถานะ', { is_active: true }],
    ['ยืนยันสถานะ', { verified_at: '2026-12-25T00:00:00Z' }],
  ])('the question of %s closes, and never turns round, when the account says otherwise', async (opener, now) => {
    const row = member({ is_active: opener !== 'คืนสถานะ' })
    people(row)
    const read = held<AdminUser | null>()
    vi.mocked(getUser).mockReturnValue(read.promise)
    const user = userEvent.setup()
    wrap(`/admin/users`)
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(box.getByRole('button', { name: opener }))
    await act(async () => read.done({ ...row, ...now }))
    await waitFor(() => expect(box.queryByRole('button', { name: 'ยกเลิก' })).toBeNull())
    expect(box.queryByRole('heading', { level: 3 })).toBeNull()
  })

  it.each([
    ['ยกเลิกสถานะ', inst(), inst({ status: 'suspended' })],
    ['ยืนยันสถานะ', inst({ status: 'suspended' }), inst()],
  ])('the question of %s for an institution closes too', async (opener, before, after) => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([before])
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel(before.name)
    await user.click(box.getByRole('button', { name: opener }))
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([after])
    await act(() => client.invalidateQueries({ queryKey: ['admin-institutions'] }))
    await waitFor(() => expect(box.queryByRole('heading', { level: 3 })).toBeNull())
  })

  it('rejected by somebody else while the question is open: the question closes, nothing is sent', async () => {
    people(member())
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    people(member({ verification_rejected_at: '2026-12-25T00:00:00Z' }))
    await act(() => client.invalidateQueries({ queryKey: ['admin-users'] }))
    await waitFor(() => expect(box.queryByRole('heading', { level: 3 })).toBeNull())
    expect(manageUser).not.toHaveBeenCalled()
  })

  it('answered by somebody else and not read again yet: nothing is written over, the notice names the member', async () => {
    people(member())
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(box.getByText('“ธนกร ศรีวัฒน์”')).toBeInTheDocument()
    expect(stillWaiting).toHaveBeenCalledWith('member', member().id)
    expect(manageUser).not.toHaveBeenCalled()
    expect(box.queryByRole('heading', { level: 3 })).toBeNull()
  })

  it('a suspended member nobody had checked: an answer given meanwhile is not written over', async () => {
    people(member({ is_active: false }))
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(manageUser).not.toHaveBeenCalled()
  })

  it('a suspended member rejected while the question is open: the question closes', async () => {
    people(member({ is_active: false }))
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    people(member({ is_active: false, verification_rejected_at: '2026-12-25T00:00:00Z' }))
    await act(() => client.invalidateQueries({ queryKey: ['admin-users'] }))
    await waitFor(() => expect(box.queryByRole('heading', { level: 3 })).toBeNull())
  })

  it('a member who was rejected before can still be verified, as a new decision', async () => {
    people(member({ verification_rejected_at: '2026-12-01T00:00:00Z' }))
    vi.mocked(stillWaiting).mockResolvedValue(false) // nothing waits, so it is not asked
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: member().id } })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: member().id, approve: true })
  })

  it('a failed read of the account keeps the row, and the question, on the screen', async () => {
    people(member())
    vi.mocked(getUser).mockRejectedValue(new Error('network_error'))
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    expect(await box.findByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
    expect(box.getByRole('button', { name: 'ระงับบัญชี' })).toBeInTheDocument()
  })

  it('a success is on the screen also when reading it again fails', async () => {
    people(member())
    vi.mocked(setUserSuspended).mockImplementation(async () => {
      vi.mocked(getUser).mockRejectedValue(new Error('network_error'))
      return { ok: true, data: { user_id: member().id, is_active: false } }
    })
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(await box.findByRole('button', { name: 'คืนสถานะ' })).toBeInTheDocument()
  })

  it('a right that could not be given keeps its warning, its question and its button until it is given', async () => {
    const stuck = inst({ wallet_address: null })
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([stuck])
    vi.mocked(setInstitutionApproval)
      .mockImplementationOnce(async () => {
        vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()]) // the address was saved before the chain failed
        return { ok: false, code: 'internal_error' }
      })
      .mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x3' } })
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel(stuck.name)
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    await waitFor(() => expect(listInstitutionsForAdmin).toHaveBeenCalledTimes(2))
    await act(() => new Promise((r) => setTimeout(r, 20))) // the new read is on the screen
    expect(box.getByText(/ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน/)).toBeInTheDocument()
    expect(box.getByRole('alert')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(box.queryByText(/ยังไม่ได้รับสิทธิ์/)).toBeNull())
    expect(box.queryByRole('button', { name: 'ยืนยันสถานะ' })).toBeNull()
  })

  it('a question about a request closes when somebody else has answered it', async () => {
    const waiting = inst({ status: 'pending', approved_at: null, wallet_address: null })
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([waiting])
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel(waiting.name)
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ status: 'suspended', approved_at: null, wallet_address: null })])
    await act(() => client.invalidateQueries({ queryKey: ['admin-institutions'] }))
    await waitFor(() => expect(box.queryByRole('heading', { level: 3 })).toBeNull())
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })

  it('a success keeps what was read during the identity check, also when reading again fails', async () => {
    people(member())
    const check = held<boolean>()
    ensure.mockReturnValueOnce(check.promise)
    vi.mocked(setUserSuspended).mockImplementation(async () => {
      vi.mocked(getUser).mockRejectedValue(new Error('network_error'))
      return { ok: true, data: { user_id: member().id, is_active: false } }
    })
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    people(member({ university: 'ม.ใหม่' }))
    await act(() => client.invalidateQueries({ queryKey: ['admin-users', 'one'] }))
    expect(await box.findByText('ม.ใหม่')).toBeInTheDocument()
    await act(async () => check.done(true))
    expect(await box.findByRole('button', { name: 'คืนสถานะ' })).toBeInTheDocument()
    expect(box.getByText('ม.ใหม่')).toBeInTheDocument()
  })
})
