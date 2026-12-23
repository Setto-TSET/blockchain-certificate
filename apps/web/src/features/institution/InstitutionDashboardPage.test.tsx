import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { getInstitutionDashboard } from '../../services/dashboard'
import { InstitutionDashboardPage } from './InstitutionDashboardPage'

vi.mock('../../services/dashboard', () => ({ getInstitutionDashboard: vi.fn() }))
vi.mock('../../services/people', () => ({ listInstitutionPeople: vi.fn(async () => []) }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ memberships: [{ institution_id: 'i1', member_role: 'issuer' }] }) }))

it('leads to the issuing page and to the certificates that failed', async () => {
  vi.mocked(getInstitutionDashboard).mockResolvedValue({ name: 'สถาบัน', status: 'approved', certs: { verified: 1, revoked: 0, pending: 0, failed: 2 }, members: { active: 1 } } as never)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/institution/i1/dashboard']}>
        <Routes><Route path="/institution/:instId/dashboard" element={<InstitutionDashboardPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('link', { name: 'ออกเกียรติบัตร' })).toHaveAttribute('href', '/institution/i1/certificates/issue')
  expect(screen.getByRole('link', { name: 'ดูใบที่บันทึกไม่สำเร็จ' })).toHaveAttribute('href', '/institution/i1/certificates?status=failed')
  expect(screen.getByText('เฉพาะใบที่คุณออก')).toBeInTheDocument()
})
