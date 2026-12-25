import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { anchorFile, listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { Toaster } from '../../components/ui/Toaster'
import { RequestsPage } from './RequestsPage'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), listReviewQueue: vi.fn(), listVerifyQueue: vi.fn(), stillWaiting: vi.fn(),
  setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(), anchorFile: vi.fn(),
}))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example/about',
  status: 'pending', created_at: ago(9), approved_at: null, request: { id: 'r1', created_at: ago(2) }, ...over,
})
const member = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'm1', name: 'นภัสสร บุญมา', email: 'n@x.th', role: 'learner', is_active: true, created_at: ago(1), last_seen_at: null, avatar_url: null, verified_at: null, university: null, ...over,
})
const doc = (over: Partial<ReviewItem> = {}): ReviewItem => ({
  id: 'd1', title: 'ค่ายภาษา', mime_type: 'image/png', size_bytes: 2048, created_at: ago(3), owner_id: 'u1', owner_name: 'ธนกร ใจดี', owner_avatar: null, url: 'https://files.example/d1', ...over,
})

let client: QueryClient
/** The lists are read again behind the person's back. */
const reread = () => act(async () => { await client.refetchQueries({ queryKey: ['admin-requests'] }) })
function wrap(at = '/admin/requests') {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role: 'platform_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  const router = createMemoryRouter([{ path: '/admin/requests', element: <><RequestsPage /><Toaster /></> }, { path: '/admin', element: <p>หน้าอื่น</p> }], { initialEntries: ['/admin', at], initialIndex: 1 })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}
const list = () => screen.findByRole('list', { name: 'คำขอที่รอตรวจ' })
const press = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) => screen.findByRole('button', { name }).then((b) => user.click(b))
/** Whether closing the tab is held. The page's guard comes and goes in the same step, a moment after what the screen shows. */
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
/** A phone: `lg` does not match. */
const phone = () => vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', undefined) // wide
  ensure.mockResolvedValue(true)
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(listReviewQueue).mockResolvedValue([doc()])
  vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
  vi.mocked(listVerifyQueue).mockResolvedValue([member()])
  vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'm1' } })
  vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
  vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: { tx_hash: '0x2' } } } as Awaited<ReturnType<typeof reviewFile>>)
})

describe('คำขอยืนยันสถานะ: the list', () => {
  it('puts the longest wait first, opens it, and says which one is open', async () => {
    const router = wrap()
    const rows = within(await list()).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('ค่ายภาษา'), expect.stringContaining('โรงเรียนตัวอย่างวิทยา'), expect.stringContaining('นภัสสร บุญมา')])
    expect(rows[0]).toHaveTextContent('รอ 3 วัน')
    expect(rows[1]).toHaveTextContent('school.example') // the host only
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
    expect(rows[0]).toHaveAttribute('aria-current', 'true')
    expect(router.state.location.search).toBe('?id=d1')
  })

  it('the filter has a count for each kind, and stays in the address', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await list()
    const chips = within(screen.getByRole('group', { name: 'ประเภทคำขอ' }))
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด3', 'เอกสาร1', 'สถาบัน1', 'สมาชิก1'])
    await user.click(chips.getByRole('button', { name: /สมาชิก/ }))
    expect(within(await list()).getAllByRole('button')).toHaveLength(1)
    await waitFor(() => expect(router.state.location.search).toBe('?tab=member&id=m1'))
  })

  it('shows every waiting member, 50 at a time', async () => {
    vi.mocked(listVerifyQueue).mockResolvedValue(Array.from({ length: 75 }, (_, i) => member({ id: `m${i}`, name: `สมาชิก ${i}`, created_at: ago(100 - i) })))
    const user = userEvent.setup()
    wrap('/admin/requests?tab=member')
    expect(within(await list()).getAllByRole('button')).toHaveLength(50)
    await press(user, 'แสดงเพิ่ม')
    expect(within(await list()).getAllByRole('button')).toHaveLength(75)
    expect(screen.queryByRole('button', { name: 'แสดงเพิ่ม' })).toBeNull()
  })

  it('"100+" when the API sent as many documents as it can', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue(Array.from({ length: 100 }, (_, i) => doc({ id: `d${i}` })))
    wrap()
    await list()
    expect(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด102+', 'เอกสาร100+', 'สถาบัน1', 'สมาชิก1'])
  })

  it('a kind that did not load: says which, gives no total, keeps the rest and tries only that kind again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap()
    expect(await screen.findByText(/โหลดคำขอประเภทสถาบันไม่ได้/)).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด', 'เอกสาร1', 'สถาบัน', 'สมาชิก1'])
    expect(screen.getByRole('button', { name: /นภัสสร/ })).toBeInTheDocument()
    await press(user, 'ลองอีกครั้ง')
    expect(await screen.findByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toBeInTheDocument()
    expect(listReviewQueue).toHaveBeenCalledTimes(1)
  })

  it('never says there is nothing to do while a kind is missing', async () => {
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    wrap()
    expect(await screen.findByText(/โหลดคำขอประเภทเอกสารไม่ได้/)).toBeInTheDocument()
    expect(screen.queryByText('ไม่มีคำขอที่รอการยืนยัน')).toBeNull()
  })

  it('an address of a request that is no longer waiting says so', async () => {
    const user = userEvent.setup()
    wrap('/admin/requests?id=gone')
    expect(await screen.findByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeInTheDocument()
    await press(user, 'เปิดรายการแรก')
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
  })
})

describe('คำขอยืนยันสถานะ: one answer', () => {
  it('passing a document asks in the panel, then opens the next request with the focus on its name', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    const ask = screen.getByRole('heading', { name: 'ยืนยันเอกสารนี้หรือไม่' })
    expect(ask).toHaveFocus()
    expect(screen.getByText(/บันทึกแล้วย้อนกลับไม่ได้/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(reviewFile).toHaveBeenCalledWith('d1', true, undefined)
    expect(ensure).not.toHaveBeenCalled() // the API asks for no identity check here
    const next = await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })
    expect(next).toHaveFocus()
    expect(within(await list()).queryByText('ค่ายภาษา')).toBeNull()
    expect(router.state.location.search).toBe('?id=i1')
    expect(screen.getByText(/ยืนยัน "ค่ายภาษา" แล้ว/)).toBeInTheDocument()
  })

  it('closing the question gives the focus back to the button that opened it', async () => {
    const user = userEvent.setup()
    wrap()
    await press(user, 'ปฏิเสธ ค่ายภาษา')
    await press(user, 'ยกเลิก')
    expect(screen.getByRole('button', { name: 'ปฏิเสธ ค่ายภาษา' })).toHaveFocus()
  })

  it('refusing an institution needs a reason, and the reason stays with its request', async () => {
    const user = userEvent.setup()
    wrap('/admin/requests?id=i1')
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    await press(user, 'ปฏิเสธ')
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    await user.type(screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)'), 'ข้อมูลติดต่อไม่ครบ')
    await press(user, /^ค่ายภาษา|ค่ายภาษา.*รอ/) // another request, and back
    await user.click(within(await list()).getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ }))
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    expect(screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)')).toHaveValue('ข้อมูลติดต่อไม่ครบ')
    await press(user, 'ปฏิเสธ')
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ข้อมูลติดต่อไม่ครบ')
  })

  it('identity not confirmed: nothing is sent, and the question stays', async () => {
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
    expect(manageUser).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'ยืนยันสถานะสมาชิกนี้หรือไม่' })).toBeInTheDocument()
  })

  it('a member somebody answered in the meantime is not answered again', async () => {
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/requests?tab=member&id=m1')
    await press(user, 'ปฏิเสธ นภัสสร บุญมา')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await press(user, 'ปฏิเสธ')
    expect(await screen.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(manageUser).not.toHaveBeenCalled()
    expect(await screen.findByText('ไม่มีคำขอประเภทสมาชิกที่รอการยืนยัน')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('while it is sent the other requests cannot be opened, and leaving asks first', async () => {
    let done = (_: Awaited<ReturnType<typeof manageUser>>) => {}
    vi.mocked(manageUser).mockReturnValue(new Promise((r) => { done = r }))
    const user = userEvent.setup()
    const router = wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    for (const row of within(await list()).getAllByRole('button')) expect(row).toBeDisabled()
    await waitFor(() => expect(leaving()).toBe(true))
    act(() => { void router.navigate('/admin') })
    expect(await screen.findByRole('dialog', { name: 'กำลังส่งคำตอบอยู่' })).toBeInTheDocument()
    await press(user, 'อยู่หน้านี้ต่อ')
    await act(async () => done({ ok: true, data: { user_id: 'm1' } }))
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toHaveFocus()
  })

  it('nobody passes a document of their own', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue([doc({ owner_id: 'staff' })])
    const user = userEvent.setup()
    wrap()
    expect(await screen.findByText('คุณอัปโหลดเอกสารนี้เอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ยืนยัน/ })).toBeNull()
    await press(user, 'เลือกหลายรายการ')
    expect(within(await list()).getByRole('checkbox', { name: /ค่ายภาษา/ })).toBeDisabled()
  })
})

describe('a document that passed but is not on the blockchain', () => {
  const passed = { ok: true, data: { id: 'd1', review_status: 'verified', anchor: null, anchor_error: 'chain_unavailable' } } as unknown as Awaited<ReturnType<typeof reviewFile>>
  const recorded = (status: string) => ({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: { certificate_id: 'c1', status, tx_hash: null, cid: null, doc_hash: 'h' } } }) as Awaited<ReturnType<typeof anchorFile>>
  it('stays above the list until it is recorded, and leaving asks first', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passed)
    vi.mocked(anchorFile).mockResolvedValueOnce({ ok: false, code: 'chain_unavailable' }).mockResolvedValueOnce(recorded('pending')).mockResolvedValueOnce(recorded('verified'))
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    const strip = within(await screen.findByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' }))
    await user.click(within(await list()).getByRole('button', { name: /นภัสสร/ })) // other requests stay open to use
    act(() => { void router.navigate('/admin') })
    await press(user, 'อยู่หน้านี้ต่อ')
    await user.click(strip.getByRole('button', { name: 'ลองอีกครั้ง ค่ายภาษา' }))
    expect(strip.getByText('ค่ายภาษา')).toBeInTheDocument()
    await user.click(strip.getByRole('button', { name: 'ลองอีกครั้ง ค่ายภาษา' })) // sent, but not confirmed yet
    expect(await screen.findByText('กำลังบันทึกลงบล็อกเชน')).toBeInTheDocument()
    expect(strip.getByText('ค่ายภาษา')).toBeInTheDocument()
    await user.click(strip.getByRole('button', { name: 'ลองอีกครั้ง ค่ายภาษา' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toBeNull())
    await waitFor(() => expect(leaving()).toBe(false))
    await act(() => router.navigate('/admin'))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
  })

  it('a lost reply is not a refusal: the document has left the queue, so only the recording is left', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
  })

  it('the reply and the queue were both lost: it goes above the list once the queue is read without it', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockRejectedValueOnce(new Error('network_error'))
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่สำเร็จ')
    expect(screen.queryByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toBeNull()
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await reread()
    expect(await screen.findByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
    expect(await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toHaveFocus()
    expect(router.state.location.search).toBe('?id=i1')
  })

  it('recording it does not take the focus from somebody who is typing', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passed)
    let done = (_: Awaited<ReturnType<typeof anchorFile>>) => {}
    vi.mocked(anchorFile).mockReturnValue(new Promise((r) => { done = r }))
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    await press(user, 'ลองอีกครั้ง ค่ายภาษา')
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    const reason = screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)')
    await user.type(reason, 'ข้อมูล')
    await act(async () => done(recorded('verified')))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toBeNull())
    expect(reason).toHaveFocus()
  })
})

describe('the lists are read again meanwhile', () => {
  it('the request being sent stays open, and what went wrong is shown', async () => {
    let done = (_: Awaited<ReturnType<typeof manageUser>>) => {}
    vi.mocked(manageUser).mockReturnValue(new Promise((r) => { done = r }))
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await reread()
    await waitFor(() => expect(screen.queryByRole('button', { name: /นภัสสร/ })).toBeNull()) // out of the list
    expect(screen.getByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toBeInTheDocument()
    expect(screen.queryByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeNull()
    await act(async () => done({ ok: false, code: 'network_error' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่สำเร็จ')
  })

  it('the last answer in a filter leaves no id in the address', async () => {
    const user = userEvent.setup()
    const router = wrap('/admin/requests?tab=member&id=m1')
    const seen: string[] = []
    router.subscribe((s) => seen.push(s.location.search))
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByText('ไม่มีคำขอประเภทสมาชิกที่รอการยืนยัน')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?tab=member')
    expect(seen).not.toContain('?tab=member&id=m1')
  })
})

describe('an address of a request in a list that did not load', () => {
  it.each([['wide', () => {}], ['on a phone', phone]])('says that, not that somebody answered it, and tries again (%s)', async (_, size) => {
    size()
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap('/admin/requests?id=i1')
    await waitFor(() => expect(screen.getAllByText(/โหลดคำขอประเภทสถาบันไม่ได้/)).toHaveLength(2)) // the one above the list is out of view on a phone
    expect(screen.queryByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeNull()
    await user.click(screen.getAllByRole('button', { name: 'ลองอีกครั้ง' }).at(-1)!)
    expect(await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toHaveFocus()
  })
})

describe('after a list that did not load was tried again', () => {
  const NONE = 'ไม่พบคำขอนี้ในรายการที่รอ'
  const retry = async (user: ReturnType<typeof userEvent.setup>) => { await screen.findAllByRole('button', { name: 'ลองอีกครั้ง' }); await user.click(screen.getAllByRole('button', { name: 'ลองอีกครั้ง' }).at(-1)!) }

  it('a slower second list does not take the focus from somebody who is typing by then', async () => {
    let done = (_: AdminUser[]) => {}
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    vi.mocked(listVerifyQueue).mockRejectedValueOnce(new Error('network_error')).mockReturnValueOnce(new Promise((r) => { done = r }))
    const user = userEvent.setup()
    wrap('/admin/requests?id=i1')
    await retry(user)
    expect(await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toHaveFocus()
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    await user.type(screen.getByRole('textbox'), 'ข้อมูล')
    await act(async () => done([member()]))
    await reread()
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ address: 'เลย' })])
    await reread()
    expect(await screen.findByText('เลย')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveFocus()
  })

  it.each([['wide', () => {}], ['on a phone', phone]])('a request that is not there takes the focus once (%s)', async (_, size) => {
    size()
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap('/admin/requests?id=gone')
    await retry(user)
    await waitFor(() => expect(screen.getByText(NONE)).toHaveFocus())
    if (size === phone) return
    const chip = screen.getByRole('button', { name: /^สมาชิก/ })
    await user.click(chip)
    expect(await screen.findByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toBeInTheDocument()
    expect(chip).toHaveFocus()
  })
})

describe('a request that was not sent', () => {
  it('goes with its list after a cancelled identity check', async () => {
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    await screen.findByRole('alert')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await reread()
    expect(await screen.findByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeInTheDocument()
  })

  it('stays while its error is shown, and not after another one was opened', async () => {
    vi.mocked(manageUser).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    const router = wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    await screen.findByRole('alert')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await reread()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await press(user, /ค่ายภาษา.*รอ/)
    await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })
    await act(async () => { await router.navigate('/admin/requests?id=m1') })
    expect(await screen.findByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeInTheDocument()
  })
})

describe('on a phone', () => {
  it('a request has the screen, and Back returns to its place in the list', async () => {
    phone()
    const user = userEvent.setup()
    const router = wrap()
    expect(await list()).toBeInTheDocument()
    expect(router.state.location.search).toBe('') // nothing opens by itself
    await user.click(screen.getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toHaveFocus()
    expect(screen.getByText('2 จาก 3')).toBeInTheDocument()
    await press(user, 'รายการทั้งหมด')
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toHaveFocus()
  })
})

describe('เลือกหลายรายการ', () => {
  const pick = async (user: ReturnType<typeof userEvent.setup>, ...names: RegExp[]) => {
    await press(user, 'เลือกหลายรายการ')
    for (const n of names) await user.click(within(await list()).getByRole('checkbox', { name: n }))
  }

  it('one identity check, then members, institutions and documents in turn, and a summary of what came of it', async () => {
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: false, code: 'issuer_tx_pending' })
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: null, anchor_error: 'chain_unavailable' } } as unknown as Awaited<ReturnType<typeof reviewFile>>)
    const user = userEvent.setup()
    wrap()
    await pick(user, /ค่ายภาษา/, /โรงเรียน/, /นภัสสร/)
    expect(screen.getByRole('heading', { name: 'เลือกแล้ว 3 รายการ' })).toBeInTheDocument()
    await press(user, 'ยืนยันทั้งหมด')
    await press(user, 'ยืนยันทั้งหมด')
    const end = await screen.findByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ ไม่สำเร็จ 1 รายการ' })
    expect(end).toHaveFocus()
    expect(screen.getByText('โรงเรียนตัวอย่างวิทยา: ธุรกรรมเดิมของสถาบันนี้ยังไม่เสร็จ')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
    expect(ensure).toHaveBeenCalledTimes(1)
    const order = [manageUser, setInstitutionApproval, reviewFile].map((f) => vi.mocked(f as typeof manageUser).mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    await press(user, 'เรียบร้อย')
    expect(screen.getByRole('checkbox', { name: /โรงเรียน/ })).toBeChecked() // what failed stays ticked
  })

  it('the reason goes when nothing is left to retry, and stays while something is', async () => {
    vi.mocked(reviewFile).mockResolvedValueOnce({ ok: false, code: 'forbidden' }).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'rejected' } })
    vi.mocked(listReviewQueue).mockResolvedValue([doc(), doc({ id: 'd2', title: 'ผลสอบ' })])
    const user = userEvent.setup()
    wrap()
    await pick(user, /ค่ายภาษา/)
    await press(user, 'ปฏิเสธทั้งหมด')
    await user.type(screen.getByRole('textbox'), 'ภาพไม่ชัด')
    await press(user, 'ปฏิเสธทั้งหมด')
    await press(user, 'เรียบร้อย')
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByRole('textbox')).toHaveValue('ภาพไม่ชัด')
    vi.mocked(listReviewQueue).mockResolvedValue([doc({ id: 'd2', title: 'ผลสอบ' })])
    await press(user, 'ปฏิเสธทั้งหมด')
    await press(user, 'เรียบร้อย')
    await pick(user, /ผลสอบ/)
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByRole('textbox')).toHaveValue('')
  })

  it('the ticks survive another filter, and the summary counts them all', async () => {
    const user = userEvent.setup()
    wrap()
    await pick(user, /ค่ายภาษา/)
    await user.click(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getByRole('button', { name: /สมาชิก/ }))
    await user.click(await screen.findByRole('checkbox', { name: /นภัสสร/ }))
    expect(screen.getByRole('heading', { name: 'เลือกแล้ว 2 รายการ' })).toBeInTheDocument()
  })

  it('refusing members only needs no reason; with a document among them one reason is asked for', async () => {
    const user = userEvent.setup()
    wrap()
    await pick(user, /นภัสสร/)
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.queryByRole('textbox')).toBeNull()
    await press(user, 'ยกเลิก')
    await user.click(screen.getByRole('checkbox', { name: /ค่ายภาษา/ }))
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByText('ใช้เหตุผลเดียวกันทุกรายการ')).toBeInTheDocument()
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    expect(manageUser).not.toHaveBeenCalled()
  })
})
