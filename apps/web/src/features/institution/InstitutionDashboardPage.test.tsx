import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { getInstitutionDashboard } from '../../services/dashboard'
import { InstitutionDashboardPage } from './InstitutionDashboardPage'

vi.mock('../../services/dashboard', () => ({ getInstitutionDashboard: vi.fn() }))
vi.mock('../../services/people', () => ({ listInstitutionPeople: vi.fn(async () => []) }))
const role = vi.hoisted(() => ({ value: 'issuer' }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ memberships: [{ institution_id: 'i1', member_role: role.value }] }) }))

beforeEach(() => { role.value = 'issuer' })
const show = (over: object = {}) => {
  vi.mocked(getInstitutionDashboard).mockResolvedValue({ name: 'สถาบัน', status: 'approved', approved_at: '2026-10-01T00:00:00Z', certs: { verified: 1, revoked: 0, pending: 0, failed: 2 }, members: { active: 1 }, ...over } as never)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/institution/i1/dashboard']}>
        <Routes><Route path="/institution/:instId/dashboard" element={<InstitutionDashboardPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('leads to the issuing page and to the certificates that failed', async () => {
  show()
  expect(await screen.findByRole('link', { name: 'ออกเกียรติบัตร' })).toHaveAttribute('href', '/institution/i1/certificates/issue')
  expect(screen.getByRole('link', { name: 'ดูใบที่บันทึกไม่สำเร็จ' })).toHaveAttribute('href', '/institution/i1/certificates?status=failed')
  expect(screen.getByText('เฉพาะใบที่คุณออก')).toBeInTheDocument()
})

it('a plain member is given no count: theirs would say 0 for the whole institution', async () => {
  role.value = 'member'
  show({ certs: { verified: 0, revoked: 0, pending: 0, failed: 0 } })
  expect(await screen.findByText(/สมาชิกทั่วไปไม่เห็นจำนวนเกียรติบัตร/)).toBeInTheDocument()
  expect(screen.queryByText('เกียรติบัตรที่มีผล')).toBeNull()
  expect(screen.getByRole('link', { name: 'แฟ้มสะสมผลงาน' })).toHaveAttribute('href', '/me/documents')
})

it('an institution that was never approved was refused, not withdrawn', async () => {
  show({ status: 'suspended', approved_at: null })
  expect(await screen.findByText('เจ้าหน้าที่ระบบไม่อนุมัติสถาบันนี้')).toBeInTheDocument()
  expect(screen.queryByText('สถาบันนี้ถูกยกเลิกสถานะ')).toBeNull()
})
