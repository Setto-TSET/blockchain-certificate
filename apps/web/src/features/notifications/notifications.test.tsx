import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { listNotifications, markRead, type AppNotification } from '../../services/notifications'
import { Toaster } from '../../components/ui/Toaster'
import { NotificationBell } from './NotificationBell'
import { NotificationsPage } from './NotificationsPage'

vi.mock('../../services/notifications', async (orig) => ({
  ...(await orig<typeof import('../../services/notifications')>()), listNotifications: vi.fn(), markRead: vi.fn(),
}))

let rows: AppNotification[]
beforeEach(() => {
  rows = [
    { id: 'n1', title: 'ได้รับเกียรติบัตรใหม่', body: 'ค่ายวิทย์', link: '/me/documents', is_read: false, created_at: '2026-10-25T03:42:00Z' },
    { id: 'n2', title: 'คำขอเข้าร่วมได้รับอนุมัติ', body: null, link: null, is_read: false, created_at: '2026-10-24T03:42:00Z' },
    { id: 'n3', title: 'เกียรติบัตรถูกเพิกถอน', body: null, link: '/me/documents', is_read: true, created_at: '2026-10-23T03:42:00Z' },
  ]
  vi.mocked(listNotifications).mockImplementation(async () => rows)
  vi.mocked(markRead).mockImplementation(async (_uid, id) => {
    rows = rows.map((r) => (!id || r.id === id ? { ...r, is_read: true } : r))
    return { ok: true, data: undefined }
  })
})

function show(el: ReactNode, role = 'learner', at = '/') {
  const auth = { session: { user: { id: 'u1' } } as Session, profile: { id: 'u1', role, email: 'a@b.c', visibility: 'private' } as Profile, memberships: [], otpVerified: true, loading: false } as AuthState
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[at]}>{el}<Toaster /></MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

describe('notifications', () => {
  it('bell counts unread, opens the list, and marks one read when it is opened', async () => {
    const user = userEvent.setup()
    show(<NotificationBell />)
    await user.click(await screen.findByRole('button', { name: 'การแจ้งเตือน ยังไม่อ่าน 2 รายการ' }))
    const panel = screen.getByRole('region', { name: 'การแจ้งเตือน' })
    expect(within(panel).getByRole('link', { name: 'ดูทั้งหมด' })).toHaveAttribute('href', '/notifications')
    await user.click(within(panel).getByRole('link', { name: /ยังไม่อ่าน:\s*ได้รับเกียรติบัตรใหม่/ }))
    expect(markRead).toHaveBeenCalledWith('u1', 'n1')
    expect(await screen.findByRole('button', { name: 'การแจ้งเตือน ยังไม่อ่าน 1 รายการ' })).toHaveAttribute('aria-expanded', 'false')
  })
  it('Esc closes the panel and returns focus to the bell', async () => {
    const user = userEvent.setup()
    show(<NotificationBell />)
    const bell = await screen.findByRole('button', { name: /^การแจ้งเตือน/ })
    await user.click(bell)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'การแจ้งเตือน' })).toBeNull()
    expect(bell).toHaveFocus()
  })
  it('page marks everything read and says so', async () => {
    const user = userEvent.setup()
    show(<NotificationsPage />)
    const main = within(await screen.findByRole('main'))
    await user.click(await main.findByRole('button', { name: 'อ่านแล้วทั้งหมด' }))
    expect(markRead).toHaveBeenCalledWith('u1', undefined)
    expect(await screen.findByText('ทำเครื่องหมายว่าอ่านแล้วทั้งหมด')).toBeInTheDocument()
    await waitFor(() => expect(main.queryByRole('button', { name: 'อ่านแล้วทั้งหมด' })).toBeNull())
  })
  it('a failed save is reported and the unread mark comes back', async () => {
    vi.mocked(markRead).mockResolvedValue({ ok: false, code: 'internal_error' })
    const user = userEvent.setup()
    show(<NotificationBell />)
    await user.click(await screen.findByRole('button', { name: /ยังไม่อ่าน 2/ }))
    await user.click(screen.getByRole('button', { name: /คำขอเข้าร่วมได้รับอนุมัติ/ }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /ยังไม่อ่าน 2/ })).toBeInTheDocument()
  })
  it('staff open their documents inside the staff zone', async () => {
    show(<NotificationsPage />, 'platform_admin')
    expect(await screen.findByRole('link', { name: /ได้รับเกียรติบัตรใหม่/ })).toHaveAttribute('href', '/admin/documents')
  })
})

describe('keyboard focus stays on the page', () => {
  const openBell = async (user: ReturnType<typeof userEvent.setup>, at?: string) => {
    show(<NotificationBell />, 'learner', at)
    const bell = await screen.findByRole('button', { name: /^การแจ้งเตือน/ })
    await user.click(bell)
    return { bell, panel: within(screen.getByRole('region', { name: 'การแจ้งเตือน' })) }
  }
  it.each([[/เกียรติบัตรถูกเพิกถอน/, '/me/documents'], ['ดูทั้งหมด', '/notifications']])('a link to where you already are closes the panel: %s', async (name, at) => {
    const user = userEvent.setup()
    const { bell, panel } = await openBell(user, at)
    await user.click(await panel.findByRole('link', { name }))
    expect(screen.queryByRole('region', { name: 'การแจ้งเตือน' })).toBeNull()
    expect(bell).toHaveFocus()
  })
  it('"อ่านแล้วทั้งหมด" in the panel hands the focus to its heading', async () => {
    const user = userEvent.setup()
    const { panel } = await openBell(user)
    await user.click(await panel.findByRole('button', { name: 'อ่านแล้วทั้งหมด' }))
    expect(panel.getByRole('heading', { name: 'การแจ้งเตือน' })).toHaveFocus()
  })
  it('"อ่านแล้วทั้งหมด" on the page hands the focus to the page heading', async () => {
    const user = userEvent.setup()
    show(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: 'อ่านแล้วทั้งหมด' }))
    expect(screen.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toHaveFocus()
  })
  it('an unlinked row keeps the focus once it is read', async () => {
    const user = userEvent.setup()
    show(<NotificationsPage />)
    const button = await screen.findByRole('button', { name: /คำขอเข้าร่วมได้รับอนุมัติ/ })
    const item = button.closest('li')
    await user.click(button)
    await waitFor(() => expect(screen.queryByRole('button', { name: /คำขอเข้าร่วมได้รับอนุมัติ/ })).toBeNull())
    expect(item).toHaveFocus()
  })
  it('a retry that fails again also leaves the focus on the heading', async () => {
    vi.mocked(listNotifications).mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    show(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toHaveFocus())
    expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })
  it('a failed load on the page can be tried again, then goes to the heading', async () => {
    vi.mocked(listNotifications).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    show(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('ค่ายวิทย์')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toHaveFocus())
  })
})
