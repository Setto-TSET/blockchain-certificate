import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import type { ReactNode } from 'react'
import { msgOf } from '../../lib/messages'
import { subscribeToasts, type Toast } from '../../lib/notify'
import { listMyInstitutions } from '../../services/institutions'
import { listJoinRequests, listMemberCertificates, listMembers, listMyRequests, manageMember, requestJoin, type JoinRequest } from '../../services/members'
import { MembersPage } from './MembersPage'
import { listInstitutions } from '../../services/public'
import { JoinRequestsPage } from './JoinRequestsPage'
import { MyInstitutionsPage } from './MyInstitutionsPage'

vi.mock('../../services/members', () => ({ listJoinRequests: vi.fn(), listMyRequests: vi.fn(async () => []), manageMember: vi.fn(), requestJoin: vi.fn(), listMembers: vi.fn(), listInvitations: vi.fn(async () => []), listMemberCertificates: vi.fn(), createInvitation: vi.fn() }))
vi.mock('../../services/public', () => ({ listInstitutions: vi.fn() }))
vi.mock('../../services/institutions', () => ({ listMyInstitutions: vi.fn(async () => []) }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } }, profile: { id: 'u1', role: 'learner' } }) }))

function renderAt(path: string, route: string, el: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={el} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}
function toastTitles() {
  let all: Toast[] = []
  subscribeToasts((t) => { all = t })()
  return all.map((t) => t.title)
}
const req = (p: Partial<JoinRequest>): JoinRequest => ({ user_id: 'p1', name: 'อ.สมชาย ใจดี', email: 'somchai@x.th', avatar_url: null, university: null, verified_at: null, verified_by_label: null, requested_at: '2026-11-28T00:00:00Z', ...p })

describe('คำขอเข้าร่วมสถาบัน (D-051)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists requests, filters by search and approves one', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([req({}), req({ user_id: 'p2', name: 'นายมานะ', email: 'mana@x.th' })])
    vi.mocked(manageMember).mockResolvedValue({ ok: true, data: { user_id: 'p1' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/requests', '/institution/:instId/requests', <JoinRequestsPage />)
    expect(await screen.findByText('อ.สมชาย ใจดี')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ค้นหาคำขอ'), 'มานะ')
    expect(screen.queryByText('อ.สมชาย ใจดี')).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('ค้นหาคำขอ'))
    const card = screen.getByText('อ.สมชาย ใจดี').closest('li')!
    await user.click(within(card).getByRole('button', { name: 'ยืนยัน' }))
    expect(manageMember).toHaveBeenCalledWith({ institution_id: 'i1', user_id: 'p1', action: 'approve' })
  })

  it('rejecting asks first, then sends reject for every picked request', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([req({}), req({ user_id: 'p2', name: 'นายมานะ' })])
    vi.mocked(manageMember).mockResolvedValue({ ok: true, data: { user_id: 'x' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/requests', '/institution/:instId/requests', <JoinRequestsPage />)
    await user.click(await screen.findByLabelText('เลือก อ.สมชาย ใจดี'))
    await user.click(screen.getByLabelText('เลือก นายมานะ'))
    await user.click(screen.getByRole('button', { name: 'ปฏิเสธที่เลือก' }))
    const dialog = screen.getByRole('dialog', { name: 'ปฏิเสธคำขอเข้าร่วมหรือไม่' })
    await user.click(within(dialog).getByRole('button', { name: 'ปฏิเสธ' }))
    expect(vi.mocked(manageMember).mock.calls.map((c) => [c[0].user_id, c[0].action])).toEqual([['p1', 'reject'], ['p2', 'reject']])
  })
})

describe('คำขอเข้าร่วมสถาบัน ในแท็บ', () => {
  it('searching keeps the tab in the address (D-085)', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([req({})])
    let at = ''
    function Where() { at = useLocation().search; return null }
    const user = userEvent.setup()
    renderAt('/institution/i1/members?tab=requests', '/institution/:instId/members', <><Where /><JoinRequestsPage /></>)
    await user.type(await screen.findByLabelText('ค้นหาคำขอ'), 'a')
    expect(at).toBe('?tab=requests&q=a')
  })
})

describe('links between the two tabs replace history, so Back leaves the page', () => {
  beforeEach(() => vi.clearAllMocks())
  let how = ''
  function How() { how = useNavigationType() + useLocation().search; return null }

  it('from members to requests', async () => {
    vi.mocked(listMembers).mockResolvedValue([{ user_id: 'p9', name: 'คน', email: 'p@x.th', member_role: 'member', status: 'pending', joined_at: '2026-11-28T00:00:00Z' }])
    vi.mocked(listMemberCertificates).mockResolvedValue({})
    renderAt('/institution/i1/members', '/institution/:instId/members', <><How /><MembersPage /></>)
    await userEvent.setup().click(await screen.findByRole('link', { name: 'ไปที่คำขอเข้าร่วมสถาบัน' }))
    expect(how).toBe('REPLACE?tab=requests')
  })
  it('from requests to members', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([])
    renderAt('/institution/i1/members?tab=requests', '/institution/:instId/members', <><How /><JoinRequestsPage /></>)
    await userEvent.setup().click(screen.getByRole('link', { name: 'สมาชิก' }))
    expect(how).toBe('REPLACE')
  })
})

describe('สถาบันของฉัน: ขอเข้าร่วมสถาบัน (D-051)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listMyInstitutions).mockResolvedValue([])
    vi.mocked(listMyRequests).mockResolvedValue([])
  })

  const inst = (id: string, name: string) => ({ id, name, address: '', contact_email: null, website: null, logo_url: null, approved_at: null })

  it('one card for mine and what waits; the search leaves both out and sends a request', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValue([{ id: 'c', name: 'โรงเรียนสาธิต', status: 'approved', approved_at: '2026-10-01T00:00:00Z', member_role: 'member' }])
    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }])
    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง'), inst('b', 'วิทยาลัยเทคนิค'), inst('c', 'โรงเรียนสาธิต')])
    vi.mocked(requestJoin).mockResolvedValue({ ok: true, data: { institution_id: 'a', status: 'pending' } })
    const user = userEvent.setup()
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    const found = within(await screen.findByRole('list', { name: 'ผลการค้นหาสถาบัน' }))
    expect(found.getAllByRole('listitem')).toHaveLength(1)
    const mine = within(screen.getByRole('list', { name: 'สถาบันของฉัน' }))
    expect(mine.getByRole('link', { name: 'เปิดสถาบัน' })).toHaveAttribute('href', '/institution/c/dashboard')
    expect(mine.getByText('รอสถาบันยืนยัน')).toBeInTheDocument()

    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }, { institution_id: 'a', name: 'มหาวิทยาลัยตัวอย่าง' }])
    await user.click(found.getByRole('button', { name: 'ส่งคำขอเข้าร่วม มหาวิทยาลัยตัวอย่าง' }))
    expect(requestJoin).toHaveBeenCalledWith('a', 'request')
    expect(await mine.findByText('มหาวิทยาลัยตัวอย่าง')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('a refused institution reads ไม่อนุมัติ, one that lost its status ยกเลิกสถานะแล้ว', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValue([
      { id: 'a', name: 'ก', status: 'suspended', approved_at: null, member_role: 'owner' },
      { id: 'b', name: 'ข', status: 'suspended', approved_at: '2026-10-01T00:00:00Z', member_role: 'owner' },
    ])
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    const rows = within(await screen.findByRole('list', { name: 'สถาบันของฉัน' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('ไม่อนุมัติ')
    expect(rows[1]).toHaveTextContent('ยกเลิกสถานะแล้ว')
  })

  it('a request to an institution whose name cannot be read can still be cancelled', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValue([])
    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'x', name: null }])
    vi.mocked(listInstitutions).mockResolvedValue([])
    vi.mocked(requestJoin).mockResolvedValue({ ok: true, data: { institution_id: 'x', status: 'pending' } })
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    expect(await screen.findByText('สถาบันที่ไม่เปิดให้เข้าร่วมแล้ว')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'ยกเลิกคำขอ สถาบันที่ไม่เปิดให้เข้าร่วมแล้ว' }))
    expect(requestJoin).toHaveBeenCalledWith('x', 'cancel')
    await waitFor(() => expect(toastTitles()).toContain('ยกเลิกคำขอเข้าร่วมแล้ว'))
  })

  it('each cancel button says which request it cancels', async () => {
    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'a', name: 'มหาวิทยาลัยตัวอย่าง' }, { institution_id: 'b', name: 'วิทยาลัยเทคนิค' }])
    vi.mocked(listInstitutions).mockResolvedValue([])
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    expect(await screen.findByRole('button', { name: 'ยกเลิกคำขอ มหาวิทยาลัยตัวอย่าง' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ยกเลิกคำขอ วิทยาลัยเทคนิค' })).toBeInTheDocument()
  })

  it('cancelling a request the institution already answered brings the lists up to date', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValueOnce([]).mockResolvedValue([{ id: 'b', name: 'วิทยาลัยเทคนิค', status: 'approved', approved_at: '2026-10-01T00:00:00Z', member_role: 'member' }])
    vi.mocked(listMyRequests).mockResolvedValueOnce([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }]).mockResolvedValue([])
    vi.mocked(listInstitutions).mockResolvedValue([])
    vi.mocked(requestJoin).mockResolvedValue({ ok: false, code: 'member_not_pending' })
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: /^ยกเลิกคำขอ/ }))
    expect(await screen.findByRole('link', { name: 'เปิดสถาบัน' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^ยกเลิกคำขอ/ })).toBeNull()
    expect(toastTitles()).toContain(msgOf('member_not_pending').title)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('a failure that leaves the row there leaves the focus on its button', async () => {
    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }])
    vi.mocked(listInstitutions).mockResolvedValue([])
    let fail = () => {}
    vi.mocked(requestJoin).mockImplementation(() => new Promise((done) => { fail = () => done({ ok: false, code: 'network_error' }) }))
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    const cancel = await screen.findByRole('button', { name: /^ยกเลิกคำขอ/ })
    await userEvent.setup().click(cancel)
    // Chrome drops the focus of a button that gets disabled; jsdom keeps it, so the test drops it itself.
    const other = screen.getByRole('searchbox')
    act(() => { other.focus(); other.blur() })
    expect(document.body).toHaveFocus()
    fail()
    await waitFor(() => expect(listMyRequests).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(cancel).toBeEnabled())
    expect(cancel).toHaveFocus()
  })

  it('a second request does not free the first button while it is still being sent', async () => {
    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง'), inst('b', 'วิทยาลัยเทคนิค')])
    const answer: (() => void)[] = []
    vi.mocked(requestJoin).mockImplementation((id) => new Promise((done) => { answer.push(() => done({ ok: true, data: { institution_id: id, status: 'pending' } })) }))
    const user = userEvent.setup()
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    const first = await screen.findByRole('button', { name: 'ส่งคำขอเข้าร่วม มหาวิทยาลัยตัวอย่าง' })
    const second = screen.getByRole('button', { name: 'ส่งคำขอเข้าร่วม วิทยาลัยเทคนิค' })
    await user.click(first)
    await user.click(second)
    expect(first).toBeDisabled()
    expect(second).toBeDisabled()
    answer[1]!()
    await waitFor(() => expect(second).toBeEnabled())
    expect(first).toBeDisabled()
    answer[0]!()
    await waitFor(() => expect(first).toBeEnabled())
  })

  it('a later refresh that fails does not take away the search or the register link', async () => {
    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง')])
    const client = renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    await screen.findByRole('button', { name: /ส่งคำขอเข้าร่วม/ })
    vi.mocked(listMyInstitutions).mockRejectedValueOnce(new Error('down'))
    vi.mocked(listMyRequests).mockRejectedValueOnce(new Error('down'))
    await act(() => client.refetchQueries())
    expect(await screen.findByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ส่งคำขอเข้าร่วม/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ลงทะเบียนสถาบัน' })).toBeInTheDocument()
  })

  it('a retry that fails again leaves the focus on the page heading', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValue([])
    vi.mocked(listMyRequests).mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'))
    vi.mocked(listInstitutions).mockResolvedValue([])
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
    expect(listMyRequests).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('does not offer to join while it is not known where the person already is', async () => {
    vi.mocked(listMyInstitutions).mockResolvedValue([])
    vi.mocked(listMyRequests).mockRejectedValueOnce(new Error('down')).mockResolvedValue([])
    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง')])
    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
    const again = await screen.findByRole('button', { name: 'ลองอีกครั้ง' })
    expect(screen.queryByRole('button', { name: /ส่งคำขอเข้าร่วม/ })).toBeNull()
    await userEvent.setup().click(again)
    expect(await screen.findByRole('button', { name: /ส่งคำขอเข้าร่วม/ })).toBeInTheDocument()
  })
})

describe('สมาชิก: เกียรติบัตรของแต่ละคน', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows a member\'s certificates with the verify code and a share button', async () => {
    vi.mocked(listMembers).mockResolvedValue([{ user_id: 'p1', name: 'นายมานะ', email: 'mana@x.th', member_role: 'member', status: 'active', joined_at: '2026-11-28T00:00:00Z' }])
    vi.mocked(listMemberCertificates).mockResolvedValue({ p1: [{ id: '8d3b0c1e-0000-4000-8000-000000000001', activity_name: 'ค่ายวิทย์', status: 'verified', ipfs_cid: 'bafy', issued_at: '2026-11-28T00:00:00Z' }] })
    const user = userEvent.setup()
    renderAt('/institution/i1/members', '/institution/:instId/members', <MembersPage />)
    await user.click(await screen.findByRole('button', { name: 'ดูเกียรติบัตร (1)' }))
    const dialog = screen.getByRole('dialog', { name: 'เกียรติบัตรของ นายมานะ' })
    expect(within(dialog).getByText('8d3b0c1e-0000-4000-8000-000000000001')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'แชร์' }))
    expect(await screen.findByRole('dialog', { name: 'แชร์เกียรติบัตร “ค่ายวิทย์”' })).toBeInTheDocument()
  })
})
