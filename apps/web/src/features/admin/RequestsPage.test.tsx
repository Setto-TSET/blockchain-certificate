import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { anchorFile, listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { Toaster } from '../../components/ui/Toaster'
import { dismissToast, lastToastId } from '../../lib/notify'
import { RequestsPage } from './RequestsPage'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), listReviewQueue: vi.fn(), listVerifyQueue: vi.fn(), stillWaiting: vi.fn(),
  setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(), anchorFile: vi.fn(),
  // A full list of 2 documents stands for the API's 100 (answering 100 one by one is too slow for a test).
  REVIEW_LIMIT: 2,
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

function wrap(at = '/admin/requests') {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role: 'platform_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  const router = createMemoryRouter([{ path: '/admin/requests', element: <><RequestsPage /><Toaster /></> }, { path: '/admin', element: <p>หน้าอื่น</p> }], { initialEntries: ['/admin', at], initialIndex: 1 })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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
/** A window that starts wide and changes its width: a tablet that is turned. */
const turnable = () => {
  const changed = new Set<() => void>()
  const q = { matches: true, addEventListener: (_: string, f: () => void) => changed.add(f), removeEventListener: (_: string, f: () => void) => changed.delete(f) }
  vi.stubGlobal('matchMedia', () => q)
  return (wide: boolean) => act(() => { q.matches = wide; for (const f of changed) f() })
}
/** A reply that comes when the test says so. */
const later = <T,>() => {
  let come!: (v: T) => void
  const reply = new Promise<T>((r) => { come = r })
  return { reply, come: (v: T) => act(async () => { come(v) }) }
}
/** The person comes back to the browser tab after a while. What did not load is read again at once, the rest when it is more than 5 minutes old. */
const comeBack = (minutes = 0) => act(async () => {
  if (minutes) vi.setSystemTime(Date.now() + minutes * 60_000)
  window.dispatchEvent(new Event('visibilitychange'))
  await new Promise((r) => { setTimeout(r, 20) }) // the screen follows a moment later
})
/** The guard holds: the browser's own warning first, links and Back a moment later. */
const held = async () => { await waitFor(() => expect(leaving()).toBe(true)); await act(async () => {}) }
/** On a phone: Back while something is sent, and leaving is confirmed. The list is back a moment after the press. */
const backAndLeave = async (user: ReturnType<typeof userEvent.setup>, router: ReturnType<typeof wrap>) => {
  await held()
  act(() => { void router.navigate(-1) })
  await press(user, 'ออกจากหน้านี้')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'รายการทั้งหมด' })).toBeNull())
}
/** What the page said since the test began. */
const said = () => screen.queryAllByRole('alert').map((a) => a.textContent).join(' | ')

beforeEach(() => {
  vi.clearAllMocks()
  for (let i = lastToastId(); i > 0; i--) dismissToast(i) // a failure stays until it is closed, also in the next test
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
afterEach(() => { vi.useRealTimers() })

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
    expect(screen.getByText(/ยืนยัน “ค่ายภาษา” แล้ว/)).toBeInTheDocument()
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

  it('the last waiting document of a full list is answered: nothing is said to be empty until the list is read again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    vi.mocked(listReviewQueue).mockResolvedValueOnce([doc({ id: 'd0', title: 'เอกสาร A', created_at: ago(3) }), doc({ id: 'd1', title: 'เอกสาร B', created_at: ago(2) })])
    let read!: (v: ReviewItem[]) => void
    vi.mocked(listReviewQueue).mockReturnValue(new Promise((r) => { read = r })) // every read after the first hangs
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน เอกสาร A')
    await press(user, 'ยืนยัน')
    await press(user, 'ยืนยัน เอกสาร B')
    await press(user, 'ยืนยัน')
    await waitFor(() => expect(screen.queryByRole('list', { name: 'คำขอที่รอตรวจ' })).toBeNull())
    expect(screen.queryByText('ไม่มีคำขอที่รอการยืนยัน')).toBeNull()
    read([])
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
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
  it('stays above the list until it is recorded, and leaving asks first', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passed)
    vi.mocked(anchorFile).mockResolvedValueOnce({ ok: false, code: 'chain_unavailable' }).mockResolvedValueOnce({ ok: true, data: { tx_hash: '0x3' } } as unknown as Awaited<ReturnType<typeof anchorFile>>)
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

type Reviewed = Awaited<ReturnType<typeof reviewFile>>
type Managed = Awaited<ReturnType<typeof manageUser>>
const passedOnly = (anchor_error: string) => ({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: null, anchor_error } }) as unknown as Reviewed
const recorded = { ok: true, data: { id: 'd1', review_status: 'verified', anchor: { tx_hash: '0x2' } } } as unknown as Reviewed

describe('the page changes while one answer is on its way', () => {
  it('the list is read again without it: it stays open and in the list, and a failure is shown where the person is', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue([])
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    await held()
    vi.mocked(listVerifyQueue).mockResolvedValue([]) // the API saves the answer before it replies
    await comeBack(6)
    await waitFor(() => expect(listVerifyQueue).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('ไม่มีคำขอที่รอการยืนยัน')).toBeNull()
    expect(screen.queryByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toBeInTheDocument()
    expect(within(await list()).getByRole('button', { name: /นภัสสร/ })).toBeDisabled()
    await come({ ok: false, code: 'network_error' })
    expect(said()).toContain('เชื่อมต่อไม่สำเร็จ')
    expect(screen.getByRole('heading', { name: 'ยืนยันสถานะสมาชิกนี้หรือไม่' })).toBeInTheDocument()
    expect(leaving()).toBe(false)
  })

  it('its owner deleted it: told with the name, and it leaves the list', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'not_found' })
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    expect(said()).toMatch(/ไม่พบรายการ.*ยืนยัน “ค่ายภาษา” ไม่สำเร็จ/)
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('it failed, another one was opened, and the list is read again without it: it is gone from the list and the counts', async () => {
    vi.mocked(manageUser).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่สำเร็จ')
    await press(user, 'ยกเลิก')
    await user.click(within(await list()).getByRole('button', { name: /ค่ายภาษา/ }))
    vi.mocked(listVerifyQueue).mockResolvedValue([]) // a colleague answered it, or the answer was saved after all
    await comeBack(6)
    await waitFor(async () => expect(within(await list()).queryByText('นภัสสร บุญมา')).toBeNull())
    expect(screen.getByRole('button', { name: /^สมาชิก/ })).toHaveTextContent('สมาชิก0')
  })

  it('the row of the open request was pressed: a reason typed after that keeps the caret when the list is read again', async () => {
    const user = userEvent.setup()
    wrap()
    await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })
    await user.click(within(await list()).getByRole('button', { name: /ค่ายภาษา/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toHaveFocus()
    await press(user, 'ปฏิเสธ ค่ายภาษา')
    const box = screen.getByLabelText('เหตุผล (เจ้าของจะเห็นข้อความนี้)')
    await user.type(box, 'ภาพ')
    vi.mocked(listReviewQueue).mockResolvedValue([doc({ url: 'https://files.example/d1?new' })]) // every read signs a new link
    await comeBack(6)
    expect(listReviewQueue).toHaveBeenCalledTimes(2)
    expect(box).toHaveFocus()
  })

  it('the next request comes from the list as it is then, not as it was', async () => {
    const { reply, come } = later<Reviewed>()
    vi.mocked(reviewFile).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([]) // somebody else answered the one that was next
    await comeBack(6)
    await waitFor(async () => expect(within(await list()).queryByText('โรงเรียนตัวอย่างวิทยา')).toBeNull())
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await come(recorded)
    expect(await screen.findByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toHaveFocus()
    expect(router.state.location.search).toBe('?id=m1')
  })

  /** Opens the member on a phone, answers, and goes back to the list before the reply. */
  const leaveIt = async (user: ReturnType<typeof userEvent.setup>) => {
    phone()
    const router = wrap()
    await user.click(await screen.findByRole('button', { name: /นภัสสร/ }))
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    await backAndLeave(user, router)
    expect(router.state.location.search).toBe('')
    return router
  }

  it('a phone, back in the list: nothing opens by itself when the answer is in, and the focus is on the page', async () => {
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = await leaveIt(user)
    expect(document.body).not.toHaveFocus()
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByText('ยืนยัน “นภัสสร บุญมา” แล้ว')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(within(await list()).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('ค่ายภาษา'), expect.stringContaining('โรงเรียน')])
    expect(within(await list()).getByRole('button', { name: /ค่ายภาษา/ })).toBeEnabled()
  })

  it('a phone, back in the list: a failure is told, with the name', async () => {
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = await leaveIt(user)
    await come({ ok: false, code: 'network_error' })
    expect(said()).toMatch(/เชื่อมต่อไม่สำเร็จ.*ยืนยัน “นภัสสร บุญมา” ไม่สำเร็จ/)
    expect(router.state.location.search).toBe('')
    expect(within(await list()).getByRole('button', { name: /นภัสสร/ })).toBeEnabled()
  })

  it('a phone, back in the list and forward again: it cannot be answered a second time, and a failure is told', async () => {
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = await leaveIt(user)
    act(() => { void router.navigate(1) })
    await press(user, 'ออกจากหน้านี้')
    expect(await screen.findByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ยืนยัน นภัสสร บุญมา' })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('กำลังบันทึก…')
    await come({ ok: false, code: 'network_error' })
    expect(said()).toContain('เชื่อมต่อไม่สำเร็จ')
    expect(await screen.findByRole('button', { name: 'ยืนยัน นภัสสร บุญมา' })).toBeInTheDocument()
  })

  it('a phone, Back while the code is asked for: nothing is sent', async () => {
    phone()
    const { reply, come } = later<boolean>()
    ensure.mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await user.click(await screen.findByRole('button', { name: /นภัสสร/ }))
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    await act(() => router.navigate(-1))
    await come(true)
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(manageUser).not.toHaveBeenCalled()
    expect(within(await list()).getByRole('button', { name: /นภัสสร/ })).toBeEnabled()
  })

  it('the page is left: the answered request is not in the list when the person returns', async () => {
    const { reply, come } = later<Reviewed>()
    vi.mocked(reviewFile).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    await held()
    act(() => { void router.navigate('/admin') })
    await press(user, 'ออกจากหน้านี้')
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    vi.mocked(listReviewQueue).mockReturnValue(new Promise(() => {})) // the next read takes its time
    await come(recorded)
    await act(() => router.navigate('/admin/requests'))
    expect(within(await list()).queryByText('ค่ายภาษา')).toBeNull()
  })
})

describe('after the last answer', () => {
  beforeEach(() => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
  })

  it('its address is empty, so what arrives next opens by itself', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    vi.mocked(listVerifyQueue).mockResolvedValue([member()])
    await comeBack(6)
    expect(await screen.findByRole('heading', { level: 2, name: 'นภัสสร บุญมา' })).toBeInTheDocument()
  })

  it('answered by somebody else, all of them: the same', async () => {
    const router = wrap()
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await comeBack(6)
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('on a phone the focus goes to the page heading', async () => {
    phone()
    const user = userEvent.setup()
    const router = wrap()
    await user.click(await screen.findByRole('button', { name: /ค่ายภาษา/ }))
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(router.state.location.search).toBe('')
  })
})

describe('a kind that did not load is read again', () => {
  it('the list, the open question, the typed reason and the focus stay', async () => {
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap()
    await press(user, 'ปฏิเสธ ค่ายภาษา')
    const box = screen.getByLabelText('เหตุผล (เจ้าของจะเห็นข้อความนี้)')
    await user.type(box, 'ภาพไม่ชัด')
    const { reply, come } = later<AdminInstitution[]>()
    vi.mocked(listInstitutionsForAdmin).mockReturnValue(reply)
    await comeBack()
    expect(listInstitutionsForAdmin).toHaveBeenCalledTimes(2)
    expect(box).toHaveFocus()
    expect(box).toHaveValue('ภาพไม่ชัด')
    expect(screen.getByText(/โหลดคำขอประเภทสถาบันไม่ได้/)).toBeInTheDocument()
    await come([inst()])
    expect(await screen.findByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toBeInTheDocument()
    expect(box).toHaveFocus()
    expect(screen.queryByText(/โหลดคำขอประเภทสถาบันไม่ได้/)).toBeNull()
  })
})

describe('ลองอีกครั้ง for a kind that did not load', () => {
  it('the list stays, and the button says that it is at work', async () => {
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap()
    await screen.findByText(/โหลดคำขอประเภทสถาบันไม่ได้/)
    const { reply, come } = later<AdminInstitution[]>()
    vi.mocked(listInstitutionsForAdmin).mockReturnValue(reply)
    await press(user, 'ลองอีกครั้ง')
    expect(await screen.findByRole('button', { name: /ลองอีกครั้ง/, busy: true })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
    await come([inst()])
    expect(await screen.findByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })
})

describe('passed, but not on the blockchain: what is said and where the focus stays', () => {
  it('the notice names the document and says that it passed', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passedOnly('not_found'))
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    await waitFor(() => expect(said()).toContain('“ค่ายภาษา” ผ่านการตรวจสอบแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ'))
    expect(said()).not.toContain('ไม่พบเกียรติบัตรหรือสถาบันที่ระบุ')
  })

  it('recorded while a reason is typed for another request: the caret stays in the box', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passedOnly('chain_unavailable'))
    const { reply, come } = later<Awaited<ReturnType<typeof anchorFile>>>()
    vi.mocked(anchorFile).mockReturnValue(reply)
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    await press(user, 'ลองอีกครั้ง ค่ายภาษา')
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    const box = screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)')
    await user.type(box, 'ข้อมูล')
    await come({ ok: true, data: { tx_hash: '0x3' } } as unknown as Awaited<ReturnType<typeof anchorFile>>)
    expect(screen.queryByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toBeNull()
    expect(box).toHaveFocus()
  })
})

describe('the page changes while several answers are on their way', () => {
  const second = doc({ id: 'd2', title: 'แข่งขันหุ่นยนต์', created_at: ago(2) })
  /** Ticks these and answers them all. On a phone the ticked ones are opened first. */
  const start = async (user: ReturnType<typeof userEvent.setup>, ...names: RegExp[]) => {
    await press(user, 'เลือกหลายรายการ')
    for (const n of names) await user.click(within(await list()).getByRole('checkbox', { name: n }))
    if (!(window.matchMedia?.('').matches ?? true)) await press(user, 'ตรวจรายการที่เลือก')
    await press(user, 'ยืนยันทั้งหมด')
    await press(user, 'ยืนยันทั้งหมด')
  }

  it('a phone, the person leaves the ticked ones: it stops after the one being sent, tells what was done, and the rest stays ticked', async () => {
    phone()
    vi.mocked(listReviewQueue).mockResolvedValue([doc(), second])
    const { reply, come } = later<Reviewed>()
    vi.mocked(reviewFile).mockReturnValueOnce(reply)
    const user = userEvent.setup()
    const router = wrap()
    await start(user, /ค่ายภาษา/, /แข่งขันหุ่นยนต์/)
    await backAndLeave(user, router)
    expect(screen.getByRole('checkbox', { name: /แข่งขันหุ่นยนต์/ })).toBeDisabled() // the first is still being sent
    vi.mocked(listReviewQueue).mockResolvedValue([second])
    await come(passedOnly('chain_unavailable'))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /แข่งขันหุ่นยนต์/ })).toBeEnabled())
    expect(screen.getByRole('checkbox', { name: /แข่งขันหุ่นยนต์/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'ยกเลิกการเลือก' })).toBeEnabled()
    expect(reviewFile).toHaveBeenCalledTimes(1)
    expect(said()).toMatch(/ดำเนินการได้ไม่ครบทุกรายการ.*ยืนยันแล้ว 1 รายการ ยังไม่ได้ทำ 1 รายการ/)
    expect(said()).toContain('“ค่ายภาษา” ผ่านการตรวจสอบแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ')
    expect(screen.getByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
    expect(router.state.location.search).toBe('')
  })

  it('a phone, left while the code runs out: no new code is asked for', async () => {
    phone()
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    await backAndLeave(user, router)
    await come({ ok: false, code: 'reauth_required' })
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /นภัสสร/ })).toBeEnabled())
    expect(ensure).toHaveBeenCalledTimes(1) // before the run
    expect(said()).toContain('ยังไม่ได้ทำ 2 รายการ')
  })

  it('a phone, Back while the code is asked for: nothing is sent, and all stay ticked', async () => {
    phone()
    const { reply, come } = later<boolean>()
    ensure.mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    await act(() => router.navigate(-1))
    await come(true)
    expect(manageUser).not.toHaveBeenCalled()
    expect(screen.getByRole('checkbox', { name: /นภัสสร/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /นภัสสร/ })).toBeEnabled()
  })

  it('the page is left: it stops after the one being sent, tells what was done, and that one is not in the list again', async () => {
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    await held()
    act(() => { void router.navigate('/admin') })
    await press(user, 'ออกจากหน้านี้')
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    vi.mocked(listVerifyQueue).mockReturnValue(new Promise(() => {})) // the next read takes its time
    await come({ ok: true, data: { user_id: 'm1' } })
    await act(() => router.navigate('/admin/requests'))
    expect(within(await list()).queryByText('นภัสสร บุญมา')).toBeNull()
    expect(within(await list()).getByText('โรงเรียนตัวอย่างวิทยา')).toBeInTheDocument()
    expect(setInstitutionApproval).not.toHaveBeenCalled()
    expect(screen.getByText('ยืนยันแล้ว 1 รายการ ยังไม่ได้ทำ 1 รายการ')).toBeInTheDocument()
  })

  it('a request that failed alone and is then answered with others leaves the list', async () => {
    vi.mocked(manageUser).mockResolvedValueOnce({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่สำเร็จ')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await start(user, /นภัสสร/)
    await press(user, 'เรียบร้อย')
    expect(within(await list()).queryByText('นภัสสร บุญมา')).toBeNull()
  })

  it('the window gets narrow: the run goes on, and the result is told', async () => {
    const turn = turnable()
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    turn(false)
    expect(screen.getByText('กำลังดำเนินการ 1/2')).toBeInTheDocument()
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByText('ยืนยันแล้ว 2 รายการ')).toBeInTheDocument()
    expect(setInstitutionApproval).toHaveBeenCalledTimes(1)
    expect(leaving()).toBe(false)
    expect(screen.getByRole('button', { name: 'เลือกหลายรายการ' })).toBeEnabled()
    expect(document.body).not.toHaveFocus()
  })

  it('the window got narrow and an open request takes the screen at the end: the focus goes to its name', async () => {
    const turn = turnable()
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await waitFor(() => expect(router.state.location.search).toBe('?id=d1'))
    await start(user, /นภัสสร/, /โรงเรียน/)
    turn(false)
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByText('ยืนยันแล้ว 2 รายการ')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toHaveFocus() // the page heading is out of view
  })

  it('narrow, with a request in the address: cancelling the selection puts the focus on its name', async () => {
    const turn = turnable()
    const user = userEvent.setup()
    const router = wrap()
    await waitFor(() => expect(router.state.location.search).toBe('?id=d1'))
    await press(user, 'เลือกหลายรายการ')
    turn(false)
    await press(user, 'ยกเลิกการเลือก')
    expect(screen.getByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toHaveFocus()
  })

  it('the skip link to the content does not stop the run', async () => {
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    const router = wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    await held()
    await act(() => router.navigate({ pathname: '/admin/requests', search: router.state.location.search, hash: '#main' }))
    expect(router.state.location.hash).toBe('#main') // the guard does not ask about it
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ' })).toBeInTheDocument()
    expect(setInstitutionApproval).toHaveBeenCalledTimes(1)
  })

  it('answered by somebody else already, and nothing is left: the notice does not say to pick the rest', async () => {
    const turn = turnable()
    const { reply, come } = later<boolean>()
    vi.mocked(stillWaiting).mockReturnValueOnce(reply)
    const user = userEvent.setup()
    wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    turn(false)
    await come(false)
    await waitFor(() => expect(said()).toMatch(/รายการนี้ถูกตรวจไปแล้ว.*ยืนยันแล้ว 1 รายการ ไม่สำเร็จ 1 รายการ/))
    expect(said()).not.toContain('เลือกรายการที่เหลือ')
    expect(screen.getByRole('button', { name: 'เลือกหลายรายการ', hidden: true })).toBeInTheDocument()
  })

  it('a document its owner deleted is named in the summary, and does not stay ticked', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'not_found' })
    const user = userEvent.setup()
    wrap()
    await list()
    vi.mocked(listReviewQueue).mockReturnValue(new Promise(() => {})) // the next read takes its time
    await start(user, /ค่ายภาษา/)
    expect(await screen.findByText('ค่ายภาษา: ไม่พบรายการ')).toBeInTheDocument()
    await press(user, 'เรียบร้อย')
    expect(screen.getByRole('button', { name: 'เลือกหลายรายการ' })).toBeInTheDocument()
    expect(within(await list()).queryByText('ค่ายภาษา')).toBeNull()
  })

  it('narrow and wide again: the panel shows how far it is, offers no second run, and then the summary', async () => {
    const turn = turnable()
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    wrap()
    await start(user, /นภัสสร/, /โรงเรียน/)
    turn(false)
    turn(true)
    expect(screen.getByRole('status')).toHaveTextContent('กำลังดำเนินการ 1/2')
    expect(screen.queryByRole('button', { name: 'ยืนยันทั้งหมด' })).toBeNull()
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ' })).toHaveFocus()
  })

  it('a kind that did not load is read again: the run goes on in its panel', async () => {
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error')).mockReturnValue(new Promise(() => {}))
    const { reply, come } = later<Managed>()
    vi.mocked(manageUser).mockReturnValue(reply)
    const user = userEvent.setup()
    wrap()
    await start(user, /นภัสสร/, /ค่ายภาษา/)
    await comeBack()
    expect(listInstitutionsForAdmin).toHaveBeenCalledTimes(2)
    await come({ ok: true, data: { user_id: 'm1' } })
    expect(await screen.findByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ' })).toHaveFocus()
    expect(reviewFile).toHaveBeenCalledTimes(1)
  })

  it('the request that was open is among the answered ones: the next one opens, and nothing is said to be missing', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await waitFor(() => expect(router.state.location.search).toBe('?id=d1'))
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await start(user, /ค่ายภาษา/)
    await press(user, 'เรียบร้อย')
    expect(await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toBeInTheDocument()
    expect(screen.queryByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeNull()
  })
})

describe('เลือกหลายรายการ: the identity check and the reason', () => {
  const second = doc({ id: 'd2', title: 'แข่งขันหุ่นยนต์', created_at: ago(2) })
  const REASON = 'เหตุผล (เจ้าของเอกสารและผู้ดูแลสถาบันจะเห็นข้อความนี้)'
  const tick = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => user.click(within(await list()).getByRole('checkbox', { name }))
  beforeEach(() => { vi.mocked(listReviewQueue).mockResolvedValue([doc(), second]) })

  it('documents only: the identity is checked first too, and without it nothing is sent', async () => {
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap()
    await press(user, 'เลือกหลายรายการ')
    await tick(user, /ค่ายภาษา/)
    await press(user, 'ยืนยันทั้งหมด')
    await press(user, 'ยืนยันทั้งหมด')
    expect(await screen.findByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(reviewFile).not.toHaveBeenCalled()
  })

  it('the reason of one batch is not in the next', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'rejected' } } as Reviewed)
    const user = userEvent.setup()
    wrap()
    await press(user, 'เลือกหลายรายการ')
    await tick(user, /ค่ายภาษา/)
    await press(user, 'ปฏิเสธทั้งหมด')
    await user.type(screen.getByLabelText(REASON), 'ภาพไม่ชัด')
    vi.mocked(listReviewQueue).mockResolvedValue([second])
    await press(user, 'ปฏิเสธทั้งหมด')
    await press(user, 'เรียบร้อย')
    expect(reviewFile).toHaveBeenCalledWith('d1', false, 'ภาพไม่ชัด')
    await press(user, 'เลือกหลายรายการ')
    await tick(user, /แข่งขันหุ่นยนต์/)
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByLabelText(REASON)).toHaveValue('')
  })

  it('somebody else answers the ticked one while its reason is typed: the next one ticked starts with none', async () => {
    const user = userEvent.setup()
    wrap()
    await press(user, 'เลือกหลายรายการ')
    await tick(user, /ค่ายภาษา/)
    await press(user, 'ปฏิเสธทั้งหมด')
    await user.type(screen.getByLabelText(REASON), 'ภาพไม่ชัด')
    vi.mocked(listReviewQueue).mockResolvedValue([second])
    await comeBack(6)
    await waitFor(async () => expect(within(await list()).queryByText('ค่ายภาษา')).toBeNull())
    await tick(user, /แข่งขันหุ่นยนต์/)
    if (!screen.queryByLabelText(REASON)) await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByLabelText(REASON)).toHaveValue('')
  })

  it('cancelling the selection drops the reason', async () => {
    const user = userEvent.setup()
    wrap()
    for (const value of ['ภาพไม่ชัด', '']) {
      await press(user, 'เลือกหลายรายการ')
      await tick(user, /ค่ายภาษา/)
      await press(user, 'ปฏิเสธทั้งหมด')
      if (value) await user.type(screen.getByLabelText(REASON), value)
      else expect(screen.getByLabelText(REASON)).toHaveValue('')
      await press(user, 'ยกเลิกการเลือก')
    }
  })

  it('what failed stays ticked with its reason; another request in its place starts with none', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap()
    await press(user, 'เลือกหลายรายการ')
    await tick(user, /ค่ายภาษา/)
    await press(user, 'ปฏิเสธทั้งหมด')
    await user.type(screen.getByLabelText(REASON), 'ภาพไม่ชัด')
    await press(user, 'ปฏิเสธทั้งหมด')
    await press(user, 'เรียบร้อย')
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByLabelText(REASON)).toHaveValue('ภาพไม่ชัด')
    await tick(user, /แข่งขันหุ่นยนต์/)
    expect(screen.getByLabelText(REASON)).toHaveValue('ภาพไม่ชัด')
    await tick(user, /ค่ายภาษา/)
    expect(screen.getByLabelText(REASON)).toHaveValue('')
  })
})
