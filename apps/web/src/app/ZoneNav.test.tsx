import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import type { Profile } from '../features/auth/session'
import { AuthContext } from '../features/auth/useAuth'
import { ZoneNav } from './ZoneNav'

const asked = vi.hoisted(() => ({ times: 0 }))
vi.mock('../features/admin/WaitingCount', () => { asked.times += 1; throw new Error('Failed to fetch dynamically imported module') })

it('the menu stays when the piece with the number cannot be loaded', async () => {
  render(
    <AuthContext.Provider value={{ session: { user: { id: 's' } } as Session, profile: { id: 's', role: 'platform_admin', email: 's@x.th' } as Profile, memberships: [], otpVerified: true, loading: false }}>
      <MemoryRouter><ZoneNav zone="admin" open onClose={() => undefined} /></MemoryRouter>
    </AuthContext.Provider>,
  )
  await vi.waitFor(() => expect(asked.times).toBeGreaterThan(0))
  await new Promise((r) => setTimeout(r, 300))
  expect(screen.getByRole('link', { name: 'คำขอยืนยันสถานะ' })).toBeInTheDocument()
})
