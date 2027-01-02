import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { getInstitution, updateInstitutionContact } from '../../services/institutions'
import { InstitutionInfoPage } from './InstitutionInfoPage'

vi.mock('../../services/institutions', () => ({ getInstitution: vi.fn(), updateInstitutionContact: vi.fn() }))
vi.mock('../../services/dashboard', () => ({
  getInstitutionDashboard: vi.fn(async () => ({ certs: { verified: 12, revoked: 2 }, members: { active: 5 } })),
}))

const inst = { id: 'i1', name: 'วิทยาลัยทดสอบ', address: 'เชียงใหม่', contact_email: 'a@b.th', website: null, facebook_url: null, description: null, status: 'approved' as const, logo_url: null, approved_at: '2026-10-01T00:00:00Z' }

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/institution/i1/info']}>
        <Routes><Route path="/institution/:instId/info" element={<InstitutionInfoPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('InstitutionInfoPage (D-075)', () => {
  it('shows the header card with counts and a link to the public page', async () => {
    vi.mocked(getInstitution).mockResolvedValue(inst)
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'วิทยาลัยทดสอบ' })).toBeInTheDocument()
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ดูแบบที่ผู้อื่นเห็น' })).toHaveAttribute('href', '/org/i1')
    expect(screen.getByRole('tab', { name: 'ข้อมูลสถาบัน' })).toHaveAttribute('aria-selected', 'true')
  })

  it('an institution that was never approved reads ไม่อนุมัติ', async () => {
    vi.mocked(getInstitution).mockResolvedValue({ ...inst, status: 'suspended', approved_at: null })
    renderPage()
    expect(await screen.findAllByText('ไม่อนุมัติ')).not.toHaveLength(0)
    expect(screen.queryByText('ยกเลิกสถานะแล้ว')).toBeNull()
  })

  it('opens the contact tab when its link is wrong, then saves every tab at once', async () => {
    vi.mocked(getInstitution).mockResolvedValue(inst)
    vi.mocked(updateInstitutionContact).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'ช่องทางติดต่อ' }))
    await user.type(screen.getByLabelText(/Facebook/), 'not a link')
    await user.click(screen.getByRole('tab', { name: 'ข้อมูลสถาบัน' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(screen.getByRole('tab', { name: 'ช่องทางติดต่อ' })).toHaveAttribute('aria-selected', 'true')
    expect(updateInstitutionContact).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText(/Facebook/))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(updateInstitutionContact).toHaveBeenCalledWith('i1', { contact_email: 'a@b.th', website: '', facebook_url: '', description: '' })
  })
})
