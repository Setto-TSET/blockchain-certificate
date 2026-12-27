import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { ZoneNav } from '../../app/ZoneNav'
import { listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, type AdminUser, type ReviewItem } from '../../services/admin'
import { getMonthBars, getRoleCounts, getStaffNumbers } from '../../services/dashboard'
import { getSystemStatus, type SystemStatus } from '../../services/logs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { AdminDashboardPage } from './AdminDashboardPage'

vi.mock('../../services/admin', async (orig) => ({ ...(await orig<typeof import('../../services/admin')>()), listReviewQueue: vi.fn(), listInstitutionsForAdmin: vi.fn(), listVerifyQueue: vi.fn() }))
vi.mock('../../services/dashboard', () => ({ getStaffNumbers: vi.fn(), getMonthBars: vi.fn(), getRoleCounts: vi.fn() }))
vi.mock('../../services/logs', () => ({ getSystemStatus: vi.fn() }))

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()
const doc = (id: string, days: number): ReviewItem => ({ id, title: id, mime_type: 'application/pdf', size_bytes: 1, created_at: ago(days), owner_id: 'o', owner_name: 'ธนกร', owner_avatar: null, url: null })
const member = (id: string, days: number): AdminUser => ({ id, name: id, email: 't@x.th', role: 'learner', is_active: true, created_at: ago(days), last_seen_at: null, avatar_url: null, verified_at: null, university: null })
const status = (issues_left: number | null): SystemStatus => ({ network: 'sepolia', contract_address: '0xc', wallet_address: '0xw', balance_eth: '0.004', issues_left, block: 1, chain: { ok: true, ms: 1 }, ipfs: { ok: true, ms: 1 }, checked_at: ago(0) })

function wrap(role: Profile['role'], el = <AdminDashboardPage />) {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role, email: 's@x.th' } as Profile, memberships: [], otpVerified: true, loading: false }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={['/admin/dashboard']}>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return client
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listReviewQueue).mockResolvedValue([doc('d1', 6), doc('d2', 1)])
  vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
  vi.mocked(listVerifyQueue).mockResolvedValue([member('m1', 0)])
  vi.mocked(getStaffNumbers).mockResolvedValue({ members: 1290, online: 3, institutions: 12, issued: 4500 })
  vi.mocked(getMonthBars).mockResolvedValue([{ month: '2026-11', issued: 4, revoked: 1 }, { month: '2026-12', issued: 2, revoked: 0 }])
  vi.mocked(getRoleCounts).mockResolvedValue([{ role: 'learner', count: 1200 }, { role: 'educator', count: 0 }])
  vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status(14) })
})

describe('/admin/dashboard', () => {
  it('starts with the work: how many wait, of which kind, and for how long', async () => {
    wrap('platform_admin')
    const work = within(await screen.findByRole('region', { name: 'รอตรวจ 3 รายการ' }))
    expect(work.getByRole('link', { name: 'เริ่มตรวจ' })).toHaveAttribute('href', '/admin/requests')
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveTextContent('เอกสาร2รอนานที่สุด 6 วัน')
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveAttribute('href', '/admin/requests?tab=doc')
    expect(work.getByRole('link', { name: /สถาบัน/ })).toHaveTextContent('สถาบัน0ไม่มีรายการรอ')
    expect(work.getByRole('link', { name: /สมาชิก/ })).toHaveTextContent('สมาชิก1เข้ามาวันนี้')
  })

  it('nothing waits: it says so, and offers no work', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    wrap('platform_admin')
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'เริ่มตรวจ' })).not.toBeInTheDocument()
  })

  it('a kind that did not load is not counted as zero, and can be tried again', async () => {
    vi.mocked(listReviewQueue).mockRejectedValueOnce(new Error('network_error'))
    wrap('platform_admin')
    const work = within(await screen.findByRole('region', { name: 'รอตรวจ' }))
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveTextContent('เอกสารโหลดไม่ได้')
    await userEvent.setup().click(work.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('region', { name: 'รอตรวจ 3 รายการ' })).toBeInTheDocument()
  })

  it('a full list that was emptied and not read again yet is not called failed', async () => {
    const client = wrap('platform_admin')
    const work = within(await screen.findByRole('region', { name: 'รอตรวจ 3 รายการ' }))
    act(() => { client.setQueryData(['admin-requests', 'doc'], { reqs: [], full: true }) })
    const tile = work.getByRole('link', { name: /เอกสาร/ })
    await vi.waitFor(() => expect(tile).toHaveTextContent(/^เอกสาร$/))
  })

  it('one part that fails leaves the others standing', async () => {
    vi.mocked(getMonthBars).mockRejectedValue(new Error('x'))
    wrap('platform_admin')
    expect(await screen.findByText('1,290')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'ผู้ใช้แยกตามบทบาท' })).getByText('1,200')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'เกียรติบัตรรายเดือน' })).getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })

  it('a part that failed keeps its retry button while the next read is under way', async () => {
    let succeed: (bars: Awaited<ReturnType<typeof getMonthBars>>) => void = () => undefined
    vi.mocked(getMonthBars).mockRejectedValueOnce(new Error('x')).mockReturnValueOnce(new Promise((resolve) => { succeed = resolve }))
    const client = wrap('platform_admin')
    const card = within(await screen.findByRole('region', { name: 'เกียรติบัตรรายเดือน' }))
    const retry = await card.findByRole('button', { name: 'ลองอีกครั้ง' })
    // what the read every minute does
    await act(async () => { void client.refetchQueries({ queryKey: ['admin-dashboard', 'months'] }); await new Promise((r) => setTimeout(r, 20)) })
    expect(getMonthBars).toHaveBeenCalledTimes(2)
    expect(card.getByRole('button', { name: 'ลองอีกครั้ง' })).toBe(retry)
    await act(async () => succeed([{ month: '2026-12', issued: 2, revoked: 0 }]))
    expect(await card.findByRole('table')).toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'ลองอีกครั้ง' })).not.toBeInTheDocument()
  })

  it('warns the super admin about the gas while it is below 20 certificates', async () => {
    wrap('super_admin')
    expect(await screen.findByText('ค่าแก๊สเหลือพอออกเกียรติบัตรอีกประมาณ 14 ใบ')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'เติมค่าแก๊ส' })).toHaveAttribute('href', '/admin/system#gas')
  })

  it.each([20, null])('says nothing about the gas at %s', async (left) => {
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status(left) })
    wrap('super_admin')
    await screen.findByText('1,290')
    expect(screen.queryByText(/ค่าแก๊สเหลือ/)).not.toBeInTheDocument()
  })

  it('does not ask for the wallet as a platform admin', async () => {
    wrap('platform_admin')
    await screen.findByText('1,290')
    expect(getSystemStatus).not.toHaveBeenCalled()
  })
})

describe('the staff menu', () => {
  const menu = (open = true) => <ZoneNav zone="admin" open={open} onClose={() => undefined} />
  const names = (nav: string) => within(screen.getByRole('navigation', { name: nav })).getAllByRole('link').map((a) => a.textContent)

  it('has the work first, then what only the super admin sees, then their own account', async () => {
    wrap('super_admin', menu())
    expect(await screen.findByText('3')).toBeInTheDocument()
    expect(names('เมนูหลัก')).toEqual(['หน้าหลัก', 'ภาพรวม', 'คำขอยืนยันสถานะ3 รายการรอตรวจ', 'รายชื่อสมาชิก', 'รายชื่อสถาบัน', 'คลังไฟล์', 'ประวัติการทำรายการ'])
    expect(names('เฉพาะผู้ดูแลระบบสูงสุด')).toEqual(['เจ้าหน้าที่ระบบ', 'ตั้งค่าระบบ'])
    expect(names('บัญชีของฉัน')).toEqual(['ข้อมูลส่วนตัว', 'ไฟล์ของฉัน', 'ตั้งค่า'])
  })

  it('a platform admin has no such group', () => {
    wrap('platform_admin', menu())
    expect(screen.queryByRole('navigation', { name: 'เฉพาะผู้ดูแลระบบสูงสุด' })).not.toBeInTheDocument()
  })

  it('shows no number while it is not known, and reads nothing while it is closed', async () => {
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    wrap('platform_admin', menu())
    await vi.waitFor(() => expect(listVerifyQueue).toHaveBeenCalled())
    expect(names('เมนูหลัก')).toContain('คำขอยืนยันสถานะ')
    vi.clearAllMocks()
    wrap('platform_admin', menu(false))
    expect(listVerifyQueue).not.toHaveBeenCalled()
  })
})
