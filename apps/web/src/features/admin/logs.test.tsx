import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listAllAudit } from '../../services/audit'
import { listSiteLog } from '../../services/logs'
import { LogsPage } from './LogsPage'

const role = vi.hoisted(() => ({ value: 'super_admin' }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'u1', role: role.value } }) }))
vi.mock('../../services/audit', () => ({ listAllAudit: vi.fn() }))
vi.mock('../../services/logs', async (orig) => ({ ...(await orig<typeof import('../../services/logs')>()), listSiteLog: vi.fn() }))

const show = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><LogsPage /></MemoryRouter></QueryClientProvider>)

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
    expect(rows[1]).toHaveTextContent('ระบบ')
    expect(rows[1]).toHaveTextContent('ลบไฟล์ถาวร')
    expect(rows[2]).toHaveTextContent('เปิดดู 3 ครั้ง · ไม่มีวันหมดอายุ')
    expect(rows[3]).toHaveTextContent('ผู้ตรวจสอบ (ไม่ระบุตัวตน)')
    expect(rows[3]).toHaveTextContent('ค่ายวิทย์ · วิทยาลัยตัวอย่าง')
    expect(rows[3]).toHaveTextContent('ตรวจสอบแล้ว')
    expect(rows[4]).toHaveTextContent('ลบผลงาน')
    expect(rows[4]).toHaveTextContent('ผลงานของ ธนกร · image/png')
    await userEvent.setup().selectOptions(screen.getByLabelText('หมวดบันทึก', { selector: 'select' }), 'share')
    expect(listSiteLog).toHaveBeenLastCalledWith('share', expect.any(String))
  })

  it('a platform admin keeps the six categories they had', async () => {
    role.value = 'platform_admin'
    show()
    expect(await screen.findByText('ไม่มีรายการในช่วงเวลานี้')).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'ทั้งหมด' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'ลิงก์แชร์' })).not.toBeInTheDocument()
    expect(listSiteLog).not.toHaveBeenCalled()
  })
})
