import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadCsv } from '../../lib/csv'
import { listAllAudit } from '../../services/audit'
import { getWalletHistory, listSiteLog, type WalletHistory } from '../../services/logs'
import { LogsPage } from './LogsPage'

const role = vi.hoisted(() => ({ value: 'super_admin' }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'u1', role: role.value } }) }))
vi.mock('../../services/audit', () => ({ listAllAudit: vi.fn() }))
vi.mock('../../services/logs', async (orig) => ({ ...(await orig<typeof import('../../services/logs')>()), listSiteLog: vi.fn(), getWalletHistory: vi.fn(), recordExport: vi.fn() }))
vi.mock('../../lib/csv', () => ({ downloadCsv: vi.fn() }))

const show = (at = '/') => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[at]}><LogsPage /></MemoryRouter></QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listAllAudit).mockResolvedValue([])
  vi.mocked(listSiteLog).mockResolvedValue([
    { id: 'login-1', at: '2026-12-22T06:24:00Z', source: 'login', who: 'a@x.test', action: 'login', target: null, status: 'failed', meta: { ip: '10.0.0.1', device: 'Chrome' } },
    { id: 'audit-1', at: '2026-12-22T05:00:00Z', source: 'audit', who: null, action: 'file.purge', target: null, status: null, meta: { system: true } },
    { id: 'share-1', at: '2026-12-22T04:00:00Z', source: 'share', who: 'ธนกร', action: 'share.create', target: null, status: 'active', meta: { views: 3, expires_at: null } },
    { id: 'verify-1', at: '2026-12-22T03:00:00Z', source: 'verify', who: null, action: 'verify.code', target: 'ค่ายวิทย์', status: 'verified', meta: { institution: 'วิทยาลัยตัวอย่าง' } },
    { id: 'audit-2', at: '2026-12-22T02:00:00Z', source: 'audit', who: 'ธนกร', action: 'delete.portfolio_items', target: 'ผลงานของ ธนกร', status: null, meta: { mime: 'image/png' } },
  ])
})

describe('LogsPage (D-082)', () => {
  it('opens on every log for the super admin, in plain Thai', async () => {
    role.value = 'super_admin'
    show()
    const table = await screen.findByRole('table')
    expect(listSiteLog).toHaveBeenCalledWith('all', expect.any(String))
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('a@x.test')
    expect(rows[0]).toHaveTextContent('IP 10.0.0.1 · Chrome')
    expect(rows[0]).toHaveTextContent('ไม่สำเร็จ')
    expect(screen.getByText('5 รายการ')).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('ระบบ')
    expect(rows[1]).toHaveTextContent('ลบไฟล์ถาวร')
    expect(rows[2]).toHaveTextContent('เปิดดู 3 ครั้ง · ไม่มีวันหมดอายุ')
    expect(rows[3]).toHaveTextContent('ผู้ตรวจสอบ (ไม่ระบุตัวตน)')
    expect(rows[3]).toHaveTextContent('ค่ายวิทย์ · วิทยาลัยตัวอย่าง')
    expect(rows[3]).toHaveTextContent('ตรวจสอบแล้ว')
    expect(rows[4]).toHaveTextContent('ลบผลงาน')
    expect(rows[4]).toHaveTextContent('ผลงานของ ธนกร · image/png')
    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: 'หมวดบันทึก' }), 'share')
    expect(listSiteLog).toHaveBeenLastCalledWith('share', expect.any(String))
  })

  it('a platform admin keeps the six categories they had', async () => {
    role.value = 'platform_admin'
    show()
    expect(await screen.findByText('ไม่มีรายการในช่วงเวลานี้')).toBeInTheDocument()
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['สรุปภาพรวม', 'ประวัติการเข้าสู่ระบบ', 'การกระทำในระบบ', 'การออกเกียรติบัตร', 'ธุรกรรมบล็อกเชน', 'เหรียญเข้า-ออก'])
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('label') ?? g.getAttribute('aria-label'))).toEqual(['ทุกรายการ', 'ผู้ใช้และการเข้าถึง', 'เกียรติบัตรและเอกสาร', 'บล็อกเชน', 'ช่วงเวลา'])
    expect(listSiteLog).not.toHaveBeenCalled()
  })

  it('50 rows at a time; the CSV has every row that matches, also those on other pages', async () => {
    role.value = 'super_admin'
    const one = (await listSiteLog('all'))[1]!
    vi.mocked(listSiteLog).mockResolvedValue(Array.from({ length: 120 }, (_, i) => ({ ...one, id: `r${i}`, who: i < 60 ? 'ธนกร' : 'ศิรินทร์' })))
    const user = userEvent.setup()
    show()
    expect(within(await screen.findByRole('table')).getAllByRole('row')).toHaveLength(51)
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('หน้า 2 จาก 3 · 120 รายการ')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' }), 'ธนกร')
    expect(screen.getByText('หน้า 1 จาก 2 · 60 รายการ')).toBeInTheDocument() // another list starts at its first page
    await user.click(screen.getByRole('button', { name: 'ส่งออก CSV' }))
    expect(vi.mocked(downloadCsv).mock.calls[0]![1]).toHaveLength(60)
  })

  it('ดูทั้งหมด goes away with what it changed: the heading takes the focus', async () => {
    role.value = 'platform_admin'
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'ดูทั้งหมด' }))
    await waitFor(() => expect(listAllAudit).toHaveBeenLastCalledWith(undefined))
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('the pager has the name of what it turns', async () => {
    role.value = 'super_admin'
    const one = (await listSiteLog('all'))[1]!
    vi.mocked(listSiteLog).mockResolvedValue(Array.from({ length: 60 }, (_, i) => ({ ...one, id: `r${i}` })))
    show('/?tab=deletion')
    expect(await screen.findByRole('navigation', { name: 'เลื่อนหน้า การลบ' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'การลบ' })).toBeInTheDocument()
  })

  it('an explorer that does not answer: no zero, no empty list, and one button to try again', async () => {
    role.value = 'super_admin'
    const none: WalletHistory = { address: '0xab', balance_eth: '0.0412', in_eth: '0.0', out_eth: '0.0', fees_eth: '0.0', entries: [], source_ok: false }
    vi.mocked(getWalletHistory).mockResolvedValueOnce(none).mockResolvedValue({ ...none, source_ok: true, in_eth: '0.05' })
    const user = userEvent.setup()
    show('/?tab=wallet')
    expect(await screen.findByRole('alert')).toHaveTextContent('ดึงประวัติจากบล็อกเชนไม่ได้ในตอนนี้')
    const tile = (label: string) => screen.getByText(label).parentElement!
    expect(tile('ยอดคงเหลือ')).toHaveTextContent('0.0412 ETH')
    for (const label of ['เหรียญเข้า', 'เหรียญออก', 'จำนวนรายการ']) {
      expect(tile(label)).toHaveTextContent('—')
      expect(tile(label)).not.toHaveTextContent('0')
    }
    expect(screen.queryByRole('group', { name: 'ทิศทาง' })).toBeNull()
    expect(screen.queryByText(/ไม่มีรายการ/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('+0.05')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('group', { name: 'ทิศทาง' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('a search that finds nothing can be cleared', async () => {
    role.value = 'super_admin'
    const user = userEvent.setup()
    show()
    await screen.findByRole('table')
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' }), 'ไม่มีคำนี้')
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' })).toHaveValue('')
  })
})
