import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { listInstitutionsForAdmin, setInstitutionApproval, type AdminInstitution } from '../../services/admin'
import { InstitutionsPage } from './InstitutionsPage'
import { RequestsPage } from './RequestsPage'
import { adminStatusLabel } from './status'

vi.mock('../../services/admin', () => ({ listInstitutionsForAdmin: vi.fn(), setInstitutionApproval: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example',
  status: 'pending', created_at: '2026-10-18T00:00:00Z', approved_at: null, request: { id: 'r1', created_at: '2026-10-18T00:00:00Z' }, ...over,
})

function wrap(el: ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{el}</MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
})

describe('adminStatusLabel', () => {
  it('shows a never-approved suspended institution as "ไม่อนุมัติ"', () => {
    expect(adminStatusLabel({ status: 'suspended', approved_at: null })).toBe('ไม่อนุมัติ')
    expect(adminStatusLabel({ status: 'suspended', approved_at: '2026-10-01T00:00:00Z' })).toBe('ยกเลิกสถานะแล้ว')
    expect(adminStatusLabel({ status: 'approved', approved_at: '2026-10-01T00:00:00Z' })).toBe('ผ่านการยืนยัน')
  })
})

describe('/admin/requests', () => {
  it('lists pending requests with their details', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    wrap(<RequestsPage />)
    expect(await screen.findByRole('heading', { name: 'โรงเรียนตัวอย่างวิทยา' })).toBeInTheDocument()
    expect(listInstitutionsForAdmin).toHaveBeenCalledWith('pending')
    expect(screen.getByText('a@school.example')).toBeInTheDocument()
  })

  it('approves after reauth and shows the result popup', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'อนุมัติสถาบัน' }))
    const dialog = screen.getByRole('dialog', { name: 'อนุมัติสถาบัน' })
    await user.click(within(dialog).getByRole('button', { name: 'อนุมัติสถาบัน' }))
    expect(ensure).toHaveBeenCalled()
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
    expect(await screen.findByRole('dialog', { name: 'อนุมัติสถาบันแล้ว' })).toBeInTheDocument()
  })

  it('rejecting needs a reason', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: null } })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'ไม่อนุมัติสถาบัน' }))
    const dialog = screen.getByRole('dialog', { name: 'ไม่อนุมัติสถาบัน' })
    await user.click(within(dialog).getByRole('button', { name: 'ไม่อนุมัติสถาบัน' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    expect(setInstitutionApproval).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('เหตุผล'), 'ข้อมูลติดต่อไม่ครบ')
    await user.click(within(dialog).getByRole('button', { name: 'ไม่อนุมัติสถาบัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ข้อมูลติดต่อไม่ครบ')
  })

  it('stops when reauth is cancelled', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'อนุมัติสถาบัน' }))
    const dialog = screen.getByRole('dialog', { name: 'อนุมัติสถาบัน' })
    await user.click(within(dialog).getByRole('button', { name: 'อนุมัติสถาบัน' }))
    expect(setInstitutionApproval).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
  })

  it('shows API errors in the result popup', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: false, code: 'chain_pending' })
    const user = userEvent.setup()
    wrap(<RequestsPage />)
    await user.click(await screen.findByRole('button', { name: 'อนุมัติสถาบัน' }))
    await user.click(within(screen.getByRole('dialog', { name: 'อนุมัติสถาบัน' })).getByRole('button', { name: 'อนุมัติสถาบัน' }))
    expect(await screen.findByRole('dialog', { name: 'กำลังบันทึกลงบล็อกเชน' })).toBeInTheDocument()
  })

  it('empty list says so', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    wrap(<RequestsPage />)
    expect(await screen.findByText('ไม่มีคำขอที่รออนุมัติ')).toBeInTheDocument()
  })
})

describe('/admin/institutions', () => {
  it('filters by status and offers suspend for approved ones', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([
      inst({ id: 'a', name: 'สถาบันอนุมัติแล้ว', status: 'approved', approved_at: '2026-10-01T00:00:00Z', request: null }),
      inst({ id: 'b', name: 'สถาบันไม่อนุมัติ', status: 'suspended', request: null }),
    ])
    const user = userEvent.setup()
    wrap(<InstitutionsPage />)
    const row = (await screen.findByText('สถาบันอนุมัติแล้ว')).closest('tr')!
    expect(within(row).getByRole('button', { name: 'ระงับสถาบัน' })).toBeInTheDocument()
    expect(within(screen.getByText('สถาบันไม่อนุมัติ').closest('tr')!).getByText('ไม่อนุมัติ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ยกเลิกสถานะแล้ว' }))
    expect(listInstitutionsForAdmin).toHaveBeenLastCalledWith('suspended')
  })

  it('suspending needs a reason and sends approve:false', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ status: 'approved', approved_at: '2026-10-01T00:00:00Z', request: null })])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: '0x2' } })
    const user = userEvent.setup()
    wrap(<InstitutionsPage />)
    await user.click(await screen.findByRole('button', { name: 'ระงับสถาบัน' }))
    const dialog = screen.getByRole('dialog', { name: 'ระงับสถาบัน' })
    await user.type(within(dialog).getByLabelText('เหตุผล'), 'ออกเกียรติบัตรไม่ตรงความจริง')
    await user.click(within(dialog).getByRole('button', { name: 'ระงับสถาบัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ออกเกียรติบัตรไม่ตรงความจริง')
    expect(await screen.findByRole('dialog', { name: 'ระงับสถาบันแล้ว' })).toBeInTheDocument()
  })
})
