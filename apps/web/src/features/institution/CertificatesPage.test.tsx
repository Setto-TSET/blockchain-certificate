import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { MemberRole } from '../auth/session'
import { listAllIssued, retryCertificate, type IssuedCert } from '../../services/certificates'
import { CertificatesPage } from './CertificatesPage'

vi.mock('../../services/certificates', () => ({ listAllIssued: vi.fn(), retryCertificate: vi.fn(), revokeCertificate: vi.fn() }))
vi.mock('../../services/institutions', () => ({ getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', status: 'approved' }) }))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const cert = (over: Partial<IssuedCert>): IssuedCert => ({ id: 'c1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z', ...over })
const CERTS = [cert({}), cert({ id: 'c2', recipient_name: 'สมชาย ดีมาก', status: 'failed' }), cert({ id: 'c3', activity_name: 'อบรม AI', status: 'revoked', revoke_reason: 'ออกซ้ำ' })]

let where = ''
function Where() { const l = useLocation(); where = l.pathname + decodeURIComponent(l.search); return null }
function renderAt(search = '', role: MemberRole = 'owner') {
  const auth = { memberships: [{ institution_id: 'i1', member_role: role, institution_name: 'สถาบัน' }] } as unknown as AuthState
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[`/institution/i1/certificates${search}`]}>
          <Where /><Routes><Route path="/institution/:instId/certificates" element={<CertificatesPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return qc
}

beforeEach(() => { vi.clearAllMocks(); ensure.mockResolvedValue(true); vi.mocked(listAllIssued).mockResolvedValue(CERTS) })

describe('albums', () => {
  it('shows one album per activity with its count and most urgent matter, and opens it', async () => {
    const user = userEvent.setup()
    renderAt()
    const albums = within(await screen.findByRole('list', { name: 'กิจกรรม' })).getAllByRole('link')
    expect(albums).toHaveLength(2)
    const camp = screen.getByRole('link', { name: /ค่ายวิทย์/ })
    expect(camp).toHaveTextContent('2 ใบ')
    expect(camp).toHaveTextContent('บันทึกไม่สำเร็จ 1 ใบ')
    await user.click(camp)
    expect(await screen.findByRole('heading', { level: 1, name: 'ค่ายวิทย์' })).toBeInTheDocument()
    expect(where).toBe('/institution/i1/certificates?activity=ค่ายวิทย์')
    expect(screen.getByRole('link', { name: 'ออกเพิ่มในกิจกรรมนี้' })).toHaveAttribute('href', `/institution/i1/certificates/issue?activity=${encodeURIComponent('ค่ายวิทย์')}`)
  })
  it('a search counts only what matches and stays on when the album opens', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.type(await screen.findByLabelText('ค้นหาเกียรติบัตร'), 'สมชาย')
    await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
    const camp = await screen.findByRole('link', { name: /ค่ายวิทย์/ })
    expect(camp).toHaveTextContent('1 ใบ')
    expect(screen.getByRole('button', { name: 'ค้นหา' })).toHaveFocus()
    await user.click(camp)
    expect(await screen.findByRole('button', { name: 'สมชาย ดีมาก' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'สมหญิง ใจดี' })).toBeNull()
    expect(where).toContain('q=สมชาย')
  })
  it('the status filter works from the URL', async () => {
    renderAt('?status=failed')
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toHaveTextContent('1 ใบ')
    expect(screen.getByLabelText('สถานะ')).toHaveValue('failed')
  })
  it('does not tell an owner that the list is partial', async () => {
    renderAt()
    await screen.findByRole('list', { name: 'กิจกรรม' })
    expect(screen.queryByText('เฉพาะใบที่คุณออก')).toBeNull()
  })
  it('tells issuers they see only their own', async () => {
    renderAt('', 'issuer')
    expect(await screen.findByText('เฉพาะใบที่คุณออก')).toBeInTheDocument()
  })
})

describe('when there is nothing to show', () => {
  it('a failed load offers another try and shows no count', async () => {
    vi.mocked(listAllIssued).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    renderAt()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/ใบ$/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
  })
  it('nothing issued yet: offers to issue', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([])
    renderAt()
    const box = await screen.findByRole('status')
    expect(within(box).getByRole('link', { name: 'ออกเกียรติบัตร' })).toHaveAttribute('href', '/institution/i1/certificates/issue')
  })
  it('nothing found: repeats the search and clears it', async () => {
    const user = userEvent.setup()
    renderAt('?q=ไม่มี')
    expect(await screen.findByText('ไม่พบเกียรติบัตรที่ตรงกับ “ไม่มี”')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
    expect(screen.getByLabelText('ค้นหาเกียรติบัตร')).toHaveValue('')
    expect(screen.getByLabelText('ค้นหาเกียรติบัตร')).toHaveFocus()
  })
  it('an activity that is not there: links back', async () => {
    renderAt('?activity=เก่า')
    expect(await screen.findByText('ไม่พบกิจกรรมนี้')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'กิจกรรมทั้งหมด' })).toHaveAttribute('href', '/institution/i1/certificates')
  })
})

describe('certificate panel', () => {
  it('shares only live certificates, tells why one was revoked', async () => {
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    const panel = await screen.findByRole('dialog', { name: 'สมหญิง ใจดี' })
    expect(within(panel).getByText('c1')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
  })
  it('a revoked one has no share button', async () => {
    const user = userEvent.setup()
    renderAt('?activity=อบรม AI')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    expect(await screen.findByText('เหตุผล: ออกซ้ำ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })
  it('a failed one can be tried again after confirming who you are', async () => {
    vi.mocked(retryCertificate).mockResolvedValue({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'b' } })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(retryCertificate).toHaveBeenCalledWith('c2')
    expect(await screen.findByText('ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว')).toBeInTheDocument()
  })
})

describe('across a change of the list', () => {
  it('a new search or status starts the table at page 1', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(Array.from({ length: 45 }, (_, i) => cert({ id: `p${i}`, recipient_name: `คน ${i}` })))
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('หน้า 2 / 3')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ค้นหาเกียรติบัตร'), 'คน')
    await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
    expect(await screen.findByText('หน้า 1 / 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    await user.selectOptions(screen.getByLabelText('สถานะ'), 'verified')
    expect(await screen.findByText('หน้า 1 / 3')).toBeInTheDocument()
  })
  it('the result of trying again stays when the certificate leaves the filtered list', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(CERTS).mockResolvedValue(CERTS.map((c) => ({ ...c, status: 'verified' as const })))
    vi.mocked(retryCertificate).mockResolvedValue({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'b' } })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์&status=failed')
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('ไม่มีเกียรติบัตรในสถานะนี้')).toBeInTheDocument()
    expect(screen.getByText('ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว')).toBeInTheDocument()
  })
})

describe('retry and refetch', () => {
  const openFailed = async (search = '?activity=ค่ายวิทย์') => {
    const user = userEvent.setup()
    const qc = renderAt(search)
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    return { user, qc }
  }
  it('asks nothing of the server when confirming who you are is refused', async () => {
    ensure.mockResolvedValue(false)
    const { user } = await openFailed()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง')).toBeInTheDocument()
    expect(retryCertificate).not.toHaveBeenCalled()
  })
  it('reports an error from trying again', async () => {
    vi.mocked(retryCertificate).mockResolvedValue({ ok: false, code: 'network_error' })
    const { user } = await openFailed()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('dialog', { name: 'เชื่อมต่อไม่สำเร็จ' })).toBeInTheDocument()
  })
  it('keeps the list and the success message when the refetch after it fails', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(CERTS).mockRejectedValue(new Error('down'))
    vi.mocked(retryCertificate).mockResolvedValue({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'b' } })
    const { user } = await openFailed()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'สมชาย ดีมาก' })).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })
  it('keeps the panel open when the status changes under a filter', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(CERTS).mockResolvedValue(CERTS.map((c) => ({ ...c, status: 'verified' as const })))
    const { qc } = await openFailed('?activity=ค่ายวิทย์&status=failed')
    await act(() => qc.invalidateQueries())
    expect(await screen.findByText('ไม่มีเกียรติบัตรในสถานะนี้')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'สมชาย ดีมาก' })).toBeInTheDocument()
  })
  it('offers neither share nor retry while the certificate is pending', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([cert({ status: 'pending' })])
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    const panel = within(await screen.findByRole('dialog', { name: 'สมหญิง ใจดี' }))
    expect(panel.queryByRole('button', { name: 'แชร์' })).toBeNull()
    expect(panel.queryByRole('button', { name: 'ลองอีกครั้ง' })).toBeNull()
  })
})
