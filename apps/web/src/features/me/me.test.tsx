import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { listPortfolio, listReceived, uploadPortfolioFile } from '../../services/portfolio'
import { newShareSlug, updateProfile } from '../../services/profile'
import { parseSkills, precheck } from './skills'
import { UploadPage } from './UploadPage'
import { Toaster } from '../../components/ui/Toaster'
import { ProfilePage } from './ProfilePage'
import { DocumentsPage } from './DocumentsPage'

vi.mock('../../services/portfolio', async (orig) => ({
  ...(await orig<typeof import('../../services/portfolio')>()),
  uploadPortfolioFile: vi.fn(),
  listPortfolio: vi.fn(),
  listReceived: vi.fn(),
}))
vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn() }))

const profile = (over: Partial<Profile> = {}) =>
  ({ id: 'u1', role: 'learner', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'link_only', share_slug: null, skills: [], education_level: 'higher', ...over }) as Profile

function renderWith(el: ReactNode, p = profile()) {
  const auth: AuthState = { session: { user: { id: 'u1' } } as Session, profile: p, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no blob URLs; the upload preview only needs a string.
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

describe('helpers', () => {
  it('parseSkills trims, drops blanks and duplicates, caps at 20', () => {
    expect(parseSkills(' ภาษาอังกฤษ, ,ภาษาอังกฤษ,Python ')).toEqual(['ภาษาอังกฤษ', 'Python'])
    expect(parseSkills(Array.from({ length: 25 }, (_, i) => `s${i}`).join(','))).toHaveLength(20)
  })
  it('precheck mirrors the API limits', () => {
    expect(precheck({ size: 10, name: 'a.pdf' })).toBeNull()
    expect(precheck({ size: 0, name: 'a.pdf' })).toBe('file_empty')
    expect(precheck({ size: 5 * 1024 * 1024, name: 'a.pdf' })).toBe('file_too_large')
    expect(precheck({ size: 10, name: 'a.svg' })).toBe('file_type_not_allowed')
  })
  it('share slugs match the DB format', () => {
    for (let i = 0; i < 20; i++) expect(newShareSlug()).toMatch(/^[a-z0-9]{10}$/)
  })
})

describe('UploadPage', () => {
  it('uploads in turn with a 0–100 progress bar, then announces "รอตรวจสอบยืนยัน" at the bottom-right', async () => {
    vi.mocked(uploadPortfolioFile)
      .mockImplementationOnce(async (_f, _t, onProgress) => { onProgress?.(40); onProgress?.(100); return { ok: true, data: { id: 'i1', path: 'u1/x.pdf' } } })
      .mockResolvedValueOnce({ ok: false, code: 'file_magic_mismatch' })
    const user = userEvent.setup({ applyAccept: false }) // drag-and-drop bypasses the accept filter, so test without it
    renderWith(<><UploadPage /><Toaster /></>)
    await user.upload(screen.getByLabelText('เลือกไฟล์ผลงาน'), [
      new File(['%PDF-1'], 'ผลงาน1.pdf', { type: 'application/pdf' }),
      new File(['MZ'], 'ปลอม.pdf', { type: 'application/pdf' }),
      new File(['<svg/>'], 'รูป.svg', { type: 'image/svg+xml' }),
    ])
    await user.click(screen.getByRole('button', { name: 'อัปโหลด' }))
    expect(await screen.findByText('อัปโหลดเสร็จ 1 ไฟล์ รอตรวจสอบยืนยัน')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'ความคืบหน้า ผลงาน1.pdf' })).toHaveAttribute('aria-valuenow', '100')
    expect(uploadPortfolioFile).toHaveBeenCalledTimes(2) // the SVG never leaves the browser
    expect(vi.mocked(uploadPortfolioFile).mock.calls[0]?.[1]).toBe('ผลงาน1')
    expect(screen.getByText('ไฟล์ไม่ตรงกับชนิดที่ระบุ', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('ไม่รองรับไฟล์ชนิดนี้', { exact: false })).toBeInTheDocument()
  })

  it('previews the selected file and uploads it under the name typed by the user', async () => {
    vi.mocked(uploadPortfolioFile).mockResolvedValue({ ok: true, data: { id: 'i1', path: 'u1/x.png' } })
    const user = userEvent.setup()
    renderWith(<UploadPage />)
    await user.upload(screen.getByLabelText('เลือกไฟล์ผลงาน'), new File(['png'], 'scan_001.png', { type: 'image/png' }))
    expect(screen.getByRole('img', { name: 'ตัวอย่าง scan_001' })).toHaveAttribute('src', 'blob:preview')
    const name = screen.getByLabelText('ชื่อที่จะแสดง')
    await user.clear(name)
    await user.type(name, 'เกียรติบัตรค่ายภาษา')
    await user.click(screen.getByRole('button', { name: 'อัปโหลด' }))
    expect(vi.mocked(uploadPortfolioFile).mock.calls[0]?.[1]).toBe('เกียรติบัตรค่ายภาษา')
  })
})

describe('ProfilePage privacy', () => {
  it('first shareable choice creates a random slug; private keeps no new slug', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderWith(<ProfilePage />, profile({ visibility: 'private', share_slug: null }))
    await user.click(screen.getByRole('tab', { name: 'ความเป็นส่วนตัว' }))
    await user.click(screen.getByRole('button', { name: /ระดับการเปิดเผยโปรไฟล์/ }))
    await user.click(screen.getByLabelText('เปิดให้ทุกคน', { exact: false }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'บันทึก' }))
    const patch = vi.mocked(updateProfile).mock.calls[0]?.[1]
    expect(patch?.visibility).toBe('public')
    expect(patch?.share_slug).toMatch(/^[a-z0-9]{10}$/)
  })
  it('an existing slug is kept so links already sent keep working', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderWith(<ProfilePage />, profile({ visibility: 'private', share_slug: 'abc123xyz0' }))
    await user.click(screen.getByRole('tab', { name: 'ความเป็นส่วนตัว' }))
    await user.click(screen.getByRole('button', { name: /ระดับการเปิดเผยโปรไฟล์/ }))
    await user.click(screen.getByLabelText('เฉพาะคนที่มีลิงก์', { exact: false }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'บันทึก' }))
    expect(vi.mocked(updateProfile).mock.calls[0]?.[1]).toEqual({ visibility: 'link_only' })
  })
  it('privacy per field (book fig 26): the preview follows the boxes and the choice is saved', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderWith(<ProfilePage />, profile({ share_slug: 'abc123xyz0', address: 'ตาก', phone: '0812345678' }))
    await user.click(screen.getByRole('tab', { name: 'ความเป็นส่วนตัว' }))
    await user.click(screen.getByRole('button', { name: /ระดับการเปิดเผยโปรไฟล์/ }))
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).queryByText('ตาก')).toBeNull()
    await user.click(within(dlg).getByLabelText('ที่อยู่'))
    expect(within(dlg).getByText('ตาก')).toBeInTheDocument()
    await user.click(within(dlg).getByLabelText('ชื่อ-นามสกุล'))
    expect(within(dlg).getByText('ไม่เปิดเผยชื่อ')).toBeInTheDocument()
    await user.click(within(dlg).getByRole('button', { name: 'บันทึก' }))
    expect(vi.mocked(updateProfile).mock.calls[0]?.[1]).toEqual({ visibility: 'link_only', privacy: { name: false, address: true, phone: false, email: false, education: true } })
  })
})

describe('DocumentsPage', () => {
  it('lists received certificates with GLOSSARY status and own uploads', async () => {
    vi.mocked(listReceived).mockResolvedValue([{ id: 'c1', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: '2026-10-01T00:00:00Z', institution_name: 'สถาบันตัวอย่าง' }])
    vi.mocked(listPortfolio).mockResolvedValue([{ id: 'p1', title: 'โครงงาน', file_url: 'u1/a.pdf', mime_type: 'application/pdf', size_bytes: 2048, is_public: true, created_at: '2026-10-02T00:00:00Z' }])
    const user = userEvent.setup()
    renderWith(<DocumentsPage />)
    // Book fig 30: one grid, ✓ for a certificate on chain, ? for an uploaded file.
    const cert = await screen.findByRole('button', { name: /ค่ายวิทย์/ })
    const file = await screen.findByRole('button', { name: /โครงงาน/ })
    expect(within(cert).getByRole('img', { name: 'ผ่านการยืนยัน' })).toBeInTheDocument()
    expect(within(file).getByRole('img', { name: 'ยังไม่พบข้อมูลบนบล็อกเชน' })).toBeInTheDocument()
    await user.click(cert)
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByText('สถาบันตัวอย่าง', { selector: 'dd' })).toBeInTheDocument()
    expect(within(dlg).getByRole('link', { name: 'ตรวจสอบบนบล็อกเชน' })).toHaveAttribute('href', '/verify/c1')
    await user.click(within(dlg).getByRole('button', { name: 'ย้อนกลับ' }))
    await user.click(file)
    expect(within(screen.getByRole('dialog')).getByText('รอตรวจสอบยืนยัน')).toBeInTheDocument()
    expect(screen.getByText('2 KB')).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ย้อนกลับ' }))
    // File-manager tiles filter by type; the table view lists the same documents.
    await user.click(within(screen.getByRole('group', { name: 'ประเภทเอกสาร' })).getByRole('button', { name: /รอตรวจสอบ/ }))
    expect(screen.queryByRole('button', { name: /ค่ายวิทย์/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ตาราง' }))
    expect(screen.getByRole('cell', { name: 'โครงงาน' })).toBeInTheDocument()
    // Rows ticked in the table arrive already ticked in the share dialog, and stay ticked when it is cancelled.
    await user.click(screen.getByRole('checkbox', { name: 'เลือก โครงงาน' }))
    expect(screen.getByText(/เลือกแล้ว 1 รายการ/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'แชร์หรือดาวน์โหลดที่เลือก' }))
    const share = screen.getByRole('dialog')
    expect(within(share).getByRole('checkbox', { name: 'โครงงาน' })).toBeChecked()
    expect(within(share).getByRole('checkbox', { name: 'ค่ายวิทย์' })).not.toBeChecked()
    await user.click(within(share).getByRole('button', { name: 'ย้อนกลับ' }))
    expect(screen.getByRole('checkbox', { name: 'เลือก โครงงาน' })).toBeChecked()
  })
})
