import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
import { msgOf } from '../../lib/messages'
import { FilesPage } from './FilesPage'

vi.mock('../../services/files', () => ({ listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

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
