import { expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { thaiDate } from '../../lib/format'
import { MembersPage } from './MembersPage'

const AT = '2026-05-04T03:00:00Z'
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'me' } }) }))
vi.mock('../../services/members', () => ({
  listInvitations: async () => [],
  listMembers: async () => [{ user_id: 'u1', name: 'มานะ ใจดี', email: 'm@x.th', member_role: 'member', status: 'active', joined_at: '2026-01-01T00:00:00Z', verified_at: null, verified_by_label: null }],
  listMemberCertificates: async () => ({ u1: ['verified', 'unclaimed', 'revoked', 'pending', 'failed'].map((status) => ({ id: `c-${status}`, activity_name: `ใบ ${status}`, status, ipfs_cid: null, issued_at: AT })) }),
}))

it('gives the day of issue only for certificates that were issued', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/institution/i1/members']}><Routes><Route path="/institution/:instId/members" element={<MembersPage />} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  )
  await user.click(await screen.findByRole('button', { name: 'ดูเกียรติบัตร (5)' }))
  const dated = screen.getAllByRole('listitem').filter((li) => within(li).queryByText(`ออกเมื่อ ${thaiDate(AT)}`)).map((li) => within(li).getByText(/^ใบ /).textContent)
  expect(dated).toEqual(['ใบ verified', 'ใบ unclaimed', 'ใบ revoked'])
})
