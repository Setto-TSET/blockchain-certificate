import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { listInstitutionsForAdmin, listReviewQueue, listUsers, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, type AdminInstitution, type AdminUser } from '../../services/admin'
import { listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
import { msgOf } from '../../lib/messages'
import { FilesPage } from './FilesPage'
import { UsersPage } from './UsersPage'
import { InstitutionsPage } from './InstitutionsPage'
import { RequestsPage } from './RequestsPage'
import { adminStatusLabel } from './status'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), setInstitutionApproval: vi.fn(), listVerifyQueue: vi.fn(), manageUser: vi.fn(), listUsers: vi.fn(), setUserSuspended: vi.fn(),
  listReviewQueue: vi.fn(), reviewFile: vi.fn(),
}))
vi.mock('../../services/files', () => ({ listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example',
  status: 'pending', created_at: '2026-10-18T00:00:00Z', approved_at: null, request: { id: 'r1', created_at: '2026-10-18T00:00:00Z' }, ...over,
})

const member = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'abcdef12-0000-4000-8000-000000000001', name: 'ธนกร ศรีวัฒน์', email: 't@x.th', role: 'learner', is_active: true,
  created_at: '2026-11-01T00:00:00Z', last_seen_at: null, avatar_url: null, verified_at: null, university: 'ม.ตัวอย่าง', ...over,
})

function wrap(el: ReactNode) {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role: 'platform_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listVerifyQueue).mockResolvedValue([])
  vi.mocked(listReviewQueue).mockResolvedValue([])
})

describe('adminStatusLabel', () => {
  it('shows a never-approved suspended institution as "ไม่อนุมัติ"', () => {
    expect(adminStatusLabel({ status: 'suspended', approved_at: null })).toBe('ไม่อนุมัติ')
    expect(adminStatusLabel({ status: 'suspended', approved_at: '2026-10-01T00:00:00Z' })).toBe('ยกเลิกสถานะแล้ว')
    expect(adminStatusLabel({ status: 'approved', approved_at: '2026-10-01T00:00:00Z' })).toBe('ผ่านการยืนยัน')
  })
})

describe('/admin/requests (book figs 45–48)', () => {
  it('lists members and institutions waiting for verification', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(listVerifyQueue).mockResolvedValue([member()])
    wrap(<RequestsPage />)
    expect(await screen.findByText('โรงเรียนตัวอย่างวิทยา')).toBeInTheDocument()
    expect(await screen.findByText('ธนกร ศรีวัฒน์')).toBeInTheDocument()
    expect(listInstitutionsForAdmin).toHaveBeenCalledWith('pending')
  })

  it('confirms an institution after reauth and shows the book result popup', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน โรงเรียนตัวอย่างวิทยา' }))
    const dialog = screen.getByRole('dialog', { name: 'ยืนยันสถานะสถาบัน' })
    await user.click(within(dialog).getByRole('button', { name: 'ยืนยัน' }))
    expect(ensure).toHaveBeenCalled()
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
    const done = await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })
    expect(within(done).getByRole('button', { name: 'เรียบร้อย' })).toBeInTheDocument()
  })

  it('rejecting an institution needs a reason', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: null } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา' }))
    const dialog = screen.getByRole('dialog', { name: 'ปฏิเสธคำขอยืนยันสถานะ' })
    await user.click(within(dialog).getByRole('button', { name: 'ปฏิเสธ' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    expect(setInstitutionApproval).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('เหตุผล'), 'ข้อมูลติดต่อไม่ครบ')
    await user.click(within(dialog).getByRole('button', { name: 'ปฏิเสธ' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ข้อมูลติดต่อไม่ครบ')
  })

  it('stops when reauth is cancelled', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน โรงเรียนตัวอย่างวิทยา' }))
    const dialog = screen.getByRole('dialog', { name: 'ยืนยันสถานะสถาบัน' })
    await user.click(within(dialog).getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
  })

  it('เลือกหลายรายการ: one summary and one reauth, then each request in turn', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(listVerifyQueue).mockResolvedValue([member()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'x' } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'เลือกหลายรายการ' }))
    await user.click(screen.getByLabelText('เลือก โรงเรียนตัวอย่างวิทยา'))
    await user.click(screen.getByLabelText('เลือก ธนกร ศรีวัฒน์'))
    await user.click(screen.getByRole('button', { name: 'เสร็จสิ้น (2)' }))
    await user.click(within(screen.getByRole('dialog', { name: 'สรุปรายการที่เลือก 2 รายการ' })).getByRole('button', { name: 'ยืนยันทั้งหมด' }))
    expect(await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: member().id, approve: true })
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
  })

  it('เอกสาร tab (D-046): preview, reject needs a reason, then the file leaves the queue', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(listReviewQueue).mockResolvedValue([{ id: 'f1', title: 'เกียรติบัตรค่ายภาษา', mime_type: 'image/png', size_bytes: 2048, created_at: '2026-11-28T00:00:00Z', owner_id: 'u1', owner_name: 'ธนกร ใจดี', owner_avatar: null, url: 'https://signed/x.png' }])
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'f1', review_status: 'rejected' } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('tab', { name: /เอกสาร/ }))
    expect(screen.queryByText('โรงเรียนตัวอย่างวิทยา')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ดูไฟล์ เกียรติบัตรค่ายภาษา' }))
    expect(screen.getByText(/อัปโหลดโดย ธนกร ใจดี/, { selector: 'p' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog', { name: 'เกียรติบัตรค่ายภาษา' })).getByRole('button', { name: 'ปฏิเสธ' }))
    const dlg = screen.getByRole('dialog', { name: 'ต้องการปฏิเสธเอกสารนี้หรือไม่' })
    await user.click(within(dlg).getByRole('button', { name: 'ยืนยัน' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    await user.type(within(dlg).getByLabelText('เหตุผล'), 'ภาพไม่ชัด')
    await user.click(within(dlg).getByRole('button', { name: 'ยืนยัน' }))
    expect(reviewFile).toHaveBeenCalledWith('f1', false, 'ภาพไม่ชัด')
    expect(await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })).toBeInTheDocument()
  })

  it('empty list says so', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    wrap(<RequestsPage />)
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
  })
})

describe('/admin/institutions (book figs 37–40)', () => {
  it('shows cards with ID and filters by status', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([
      inst({ id: 'a1b2c3d4-0000', name: 'สถาบันยืนยันแล้ว', status: 'approved', approved_at: '2026-10-01T00:00:00Z', request: null }),
      inst({ id: 'b', name: 'สถาบันไม่อนุมัติ', status: 'suspended', request: null }),
    ])
    const user = userEvent.setup()
    wrap(<InstitutionsPage />)
    const card = await screen.findByRole('button', { name: 'ดูข้อมูล สถาบันยืนยันแล้ว' })
    expect(within(card).getByText('ID : D40000')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: 'ดูข้อมูล สถาบันไม่อนุมัติ' })).getByText('ไม่อนุมัติ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ยกเลิกสถานะแล้ว' }))
    expect(listInstitutionsForAdmin).toHaveBeenLastCalledWith('suspended')
  })

  it('ยกเลิกสถานะ asks "ต้องการยกเลิกสถานะหรือไม่", needs a reason and sends approve:false', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ status: 'approved', approved_at: '2026-10-01T00:00:00Z', request: null })])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: '0x2' } })
    const user = userEvent.setup()
    wrap(<InstitutionsPage />)
    await user.click(await screen.findByRole('button', { name: 'ดูข้อมูล โรงเรียนตัวอย่างวิทยา' }))
    await user.click(screen.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    const dialog = screen.getByRole('dialog', { name: 'ต้องการยกเลิกสถานะหรือไม่' })
    await user.type(within(dialog).getByLabelText('เหตุผล'), 'ออกเกียรติบัตรไม่ตรงความจริง')
    await user.click(within(dialog).getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ออกเกียรติบัตรไม่ตรงความจริง')
    expect(await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })).toBeInTheDocument()
  })

  it('an approved institution with no chain address offers ยืนยันสถานะ again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ status: 'approved', approved_at: '2026-10-01T00:00:00Z', request: null, wallet_address: null })])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x3' } })
    const user = userEvent.setup()
    wrap(<InstitutionsPage />)
    await user.click(await screen.findByRole('button', { name: 'ดูข้อมูล โรงเรียนตัวอย่างวิทยา' }))
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน')
    await user.click(screen.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(within(screen.getByRole('dialog', { name: 'ยืนยันสถานะสถาบัน' })).getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
  })
})

describe('/admin/users (book figs 41–44)', () => {
  it('ลบบัญชี: confirmation, reauth, then "ทำการลบบัญชีเรียบร้อย"', async () => {
    vi.mocked(listUsers).mockResolvedValue([member()])
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: member().id } })
    const user = userEvent.setup()
    wrap(<UsersPage />)
    const card = await screen.findByRole('button', { name: 'ดูข้อมูล ธนกร ศรีวัฒน์' })
    expect(within(card).getByText('ID : 000001')).toBeInTheDocument()
    await user.click(card)
    await user.click(screen.getByRole('button', { name: 'ลบบัญชี' }))
    await user.click(within(screen.getByRole('dialog', { name: 'ต้องการลบบัญชีหรือไม่' })).getByRole('button', { name: 'ยืนยัน' }))
    expect(ensure).toHaveBeenCalled()
    expect(manageUser).toHaveBeenCalledWith({ action: 'delete', user_id: member().id })
    expect(await screen.findByRole('dialog', { name: 'ทำการลบบัญชีเรียบร้อย' })).toBeInTheDocument()
  })

  it('never offers delete on yourself or a super admin', async () => {
    vi.mocked(listUsers).mockResolvedValue([member({ id: 'staff', name: 'ตัวฉัน', role: 'platform_admin' }), member({ id: 's2', name: 'ผู้ดูแลสูงสุด', role: 'super_admin' })])
    const user = userEvent.setup()
    for (const name of ['ตัวฉัน', 'ผู้ดูแลสูงสุด']) {
      cleanup()
      wrap(<UsersPage />)
      await user.click(await screen.findByRole('button', { name: `ดูข้อมูล ${name}` }))
      expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'ลบบัญชี' })).toBeNull()
    }
  })
})

describe('/admin/files', () => {
  it('a file that could not be moved to the trash: the dialog says why, once', async () => {
    vi.mocked(listLibrary).mockImplementation(async ({ view }) => (view === 'trash' ? [] : [{ id: 'f1', source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 1, owner: 'ธนกร', institution: null, cert_status: null, created_at: '2026-11-01T00:00:00Z', deleted_at: null, purge_at: null, deletable: true } satisfies LibraryFile]))
    vi.mocked(manageLibraryFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap(<FilesPage />)
    await user.click(await screen.findByRole('button', { name: 'ย้ายไปถังขยะ' }))
    const box = within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' }))
    await user.click(box.getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    expect(await box.findAllByText(msgOf('network_error').title)).toHaveLength(1) // no message over the dialog's own
  })
})
