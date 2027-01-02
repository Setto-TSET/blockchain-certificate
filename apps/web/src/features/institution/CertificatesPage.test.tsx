import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { MemberRole } from '../auth/session'
import { getInstitution } from '../../services/institutions'
import { certificateUrl, listAllIssued, retryCertificate, revokeCertificate, type IssuedCert } from '../../services/certificates'
import { CertificatesPage } from './CertificatesPage'
import { msgOf } from '../../lib/messages'

vi.mock('../../services/certificates', () => ({ certificateUrl: vi.fn(), listAllIssued: vi.fn(), retryCertificate: vi.fn(), revokeCertificate: vi.fn() }))
vi.mock('../../services/institutions', () => ({ getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', status: 'approved' }) }))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const cert = (over: Partial<IssuedCert>): IssuedCert => ({ id: 'c1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z', ...over })
const CERTS = [cert({}), cert({ id: 'c2', recipient_name: 'สมชาย ดีมาก', status: 'failed' }), cert({ id: 'c3', activity_name: 'อบรม AI', status: 'revoked', revoke_reason: 'ออกซ้ำ' })]

let where = ''
let router: ReturnType<typeof createMemoryRouter>
function Where() { const l = useLocation(); where = l.pathname + decodeURIComponent(l.search); return null }
function renderAt(search = '', role: MemberRole = 'owner') {
  const auth = { memberships: [{ institution_id: 'i1', member_role: role, institution_name: 'สถาบัน' }] } as unknown as AuthState
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={auth}>
        <RouterProvider router={(router = createMemoryRouter(
          [{ path: '/institution/:instId/certificates', element: <><Where /><CertificatesPage /></> }, { path: '*', element: <p>หน้าอื่น</p> }],
          { initialEntries: ['/before', `/institution/i1/certificates${search}`], initialIndex: 1 },
        ))} />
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

describe('keyboard focus between the list and an album', () => {
  const heading = (name: string) => screen.getByRole('heading', { level: 1, name })

  it('goes to the heading on opening an album and on the way back, not on first load', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.click(await screen.findByRole('link', { name: /ค่ายวิทย์/ }))
    expect(heading('ค่ายวิทย์')).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'กิจกรรมทั้งหมด' }))
    expect(heading('เกียรติบัตร')).toHaveFocus()
  })

  it('is left alone on first load of an album', async () => {
    renderAt('?activity=ค่ายวิทย์')
    await screen.findByRole('table')
    expect(document.body).toHaveFocus()
  })

  it('stays in a field that is still there', async () => {
    renderAt()
    const search = await screen.findByLabelText('ค้นหาเกียรติบัตร')
    act(() => search.focus())
    await act(() => router.navigate(`/institution/i1/certificates?activity=${encodeURIComponent('ค่ายวิทย์')}`))
    expect(heading('ค่ายวิทย์')).toBeInTheDocument()
    expect(search).toHaveFocus()
  })
})

describe('when there is nothing to show', () => {
  it('a failed load offers another try, shows no count, and then goes to the heading', async () => {
    vi.mocked(listAllIssued).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    renderAt()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/ใบ$/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })
  it('a retry that fails again also leaves the focus on the heading', async () => {
    vi.mocked(listAllIssued).mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    renderAt()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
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
  it('the file can be opened from the panel before deciding to revoke, without ticking it', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([cert({ ipfs_cid: 'bafyfile', mime_type: 'application/pdf' })])
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    const panel = await screen.findByRole('dialog', { name: 'สมหญิง ใจดี' })
    const tab = { close: vi.fn(), location: { href: '' }, opener: {} }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.mocked(certificateUrl).mockResolvedValueOnce({ ok: true, data: 'https://signed/x' }).mockResolvedValueOnce({ ok: false, code: 'not_found' })
    await user.click(within(panel).getByRole('button', { name: 'เปิดไฟล์' }))
    expect(certificateUrl).toHaveBeenCalledWith('c1')
    expect(tab.location.href).toBe('https://signed/x')
    expect(tab.opener).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'เลือก สมหญิง ใจดี' })).not.toBeChecked()
    await user.click(within(panel).getByRole('button', { name: 'เปิดไฟล์' }))
    expect(tab.close).toHaveBeenCalledOnce()
    expect(await screen.findByText(msgOf('not_found').title)).toBeInTheDocument()
    open.mockRestore()
  })
  it('a picture certificate is shown from a link of its own', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([cert({ ipfs_cid: 'bafyfile', mime_type: 'image/png' })])
    vi.mocked(certificateUrl).mockResolvedValue({ ok: true, data: 'https://signed/pic.png' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    const panel = await screen.findByRole('dialog', { name: 'สมหญิง ใจดี' })
    await waitFor(() => expect(panel.querySelector('img')).toHaveAttribute('src', 'https://signed/pic.png'))
  })
  it('a revoked one has no share button', async () => {
    const user = userEvent.setup()
    renderAt('?activity=อบรม AI')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    expect(await screen.findByText('เหตุผล: ออกซ้ำ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })
  it('two presses while identity is being confirmed start one retry, and a refusal frees the button', async () => {
    let answer!: (ok: boolean) => void
    ensure.mockReturnValue(new Promise<boolean>((r) => { answer = r }))
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    const again = await screen.findByRole('button', { name: /ลองอีกครั้ง/ })
    await user.click(again)
    await user.click(again)
    expect(ensure).toHaveBeenCalledTimes(1)
    await act(async () => { answer(false) })
    expect(again).toBeEnabled()
    expect(retryCertificate).not.toHaveBeenCalled()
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
    expect(screen.getByText('หน้า 2 จาก 3')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ค้นหาเกียรติบัตร'), 'คน')
    await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
    expect(await screen.findByText('หน้า 1 จาก 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    await user.selectOptions(screen.getByLabelText('สถานะ'), 'verified')
    expect(await screen.findByText('หน้า 1 จาก 3')).toBeInTheDocument()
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

describe('revoking', () => {
  const many = (count: number, status: IssuedCert['status'] = 'verified') => Array.from({ length: count }, (_, i) => cert({ id: `m${i}`, recipient_name: `คน ${i}`, status }))
  const done = { ok: true as const, data: { id: 'x', status: 'revoked' as const, tx_hash: '0x1' } }
  const openDialog = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /^เพิกถอน/ }))

  it('only live certificates can be ticked, ten at most', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([...many(12), cert({ id: 'f', recipient_name: 'ไม่ผ่าน', status: 'failed' }), cert({ id: 'p', recipient_name: 'รอ', status: 'pending' })])
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    expect(await screen.findByRole('checkbox', { name: 'เลือก ไม่ผ่าน' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'เลือก รอ' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    expect(screen.getByText(/เลือกแล้ว 10 ใบ/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างที่เลือก' }))
    expect(screen.queryByText(/เลือกแล้ว/)).toBeNull()
  })

  it('asks for a reason, names everyone, confirms identity once, then revokes', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    const box = await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 2 ใบ' })
    expect(within(box).getByText('คน 0')).toBeInTheDocument()
    expect(within(box).getByText(/ย้อนกลับไม่ได้/)).toBeInTheDocument()
    await user.click(within(box).getByRole('radio', { name: 'อื่น ๆ' }))
    await user.click(within(box).getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await within(box).findByText('ยังไม่ได้ระบุเหตุผล')).toBeInTheDocument()
    await user.type(within(box).getByLabelText('ระบุเหตุผล'), 'ผู้รับขอยกเลิก')
    await user.click(within(box).getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText('เพิกถอนเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(vi.mocked(revokeCertificate).mock.calls).toEqual([['m0', 'ผู้รับขอยกเลิก'], ['m1', 'ผู้รับขอยกเลิก']])
  })

  it('names the institution before the certificates are revoked', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(1))
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    expect(await within(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' })).findByText('สถาบัน: สถาบัน')).toBeInTheDocument()
  })
  it('shows no institution line rather than a blank one when the name cannot be loaded', async () => {
    vi.mocked(getInstitution).mockRejectedValueOnce(new Error('down'))
    vi.mocked(listAllIssued).mockResolvedValue(many(1))
    const user = userEvent.setup()
    const qc = renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await waitFor(() => expect(qc.getQueryState(['institution', 'i1'])?.status).toBe('error'))
    expect(within(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' })).queryByText(/^สถาบัน/)).toBeNull()
  })

  it('keeps the ones that failed ticked', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'revoke_failed' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText(/สำเร็จ 1 ใบ ไม่สำเร็จ 1 ใบ/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 0' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 1' })).toBeChecked()
  })

  it('sends nothing without identity confirmation, and stops when it runs out and is refused', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(3))
    ensure.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง', { exact: false })).toBeInTheDocument()
    expect(revokeCertificate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText(/สำเร็จ 1 ใบ ไม่สำเร็จ 2 ใบ/)).toBeInTheDocument()
    expect(revokeCertificate).toHaveBeenCalledTimes(2)
  })

  const sendAll = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
  }

  it('keeps the result when the status filter then finds nothing', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(many(2)).mockResolvedValue(many(2, 'revoked'))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์&status=verified')
    await sendAll(user)
    expect(await screen.findByText('ไม่มีเกียรติบัตรในสถานะนี้')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })).toBeInTheDocument()
    expect(screen.queryByText(/เลือกแล้ว/)).toBeNull()
  })

  it('keeps the result when the refetch after it fails', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(many(2)).mockRejectedValue(new Error('down'))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 0' })).toBeDisabled()
  })

  it('shows the result without waiting for the refresh, and what was revoked cannot be ticked again', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(many(2)).mockReturnValue(new Promise(() => {}))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    expect(await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 0' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^เพิกถอน/ })).toBeNull()
  })

  const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r }); return { promise, resolve } }
  const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

  it('cannot be closed or left unnoticed during a run, and keeps showing what it is sending', async () => {
    const first = deferred<typeof done>(), second = deferred<typeof done>()
    vi.mocked(listAllIssued).mockResolvedValueOnce(many(2)).mockResolvedValue([cert({ id: 'm0', recipient_name: 'คน 0', status: 'revoked' }), ...many(2).slice(1)])
    vi.mocked(revokeCertificate).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const user = userEvent.setup()
    const qc = renderAt('?activity=ค่ายวิทย์')
    expect(leaving()).toBe(false)
    await sendAll(user)
    const box = screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 2 ใบ' })
    expect(leaving()).toBe(true)
    expect(fireEvent(box, new Event('cancel', { cancelable: true }))).toBe(false)
    box.removeAttribute('open') // Chrome closes anyway on a second Esc
    fireEvent(box, new Event('close'))
    expect(box).toHaveAttribute('open')
    await act(async () => { first.resolve(done) })
    await act(() => qc.invalidateQueries())
    expect(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 2 ใบ' })).toBe(box)
    expect(within(box).getByText('คน 0')).toBeInTheDocument()
    const bar = within(box).getByRole('progressbar', { name: 'ความคืบหน้าการเพิกถอน' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '2')
    expect(bar).toHaveAttribute('data-running')
    await act(async () => { second.resolve(done) })
    expect(await screen.findByText(/เพิกถอน 2 ใบ ใครตรวจสอบ/)).toBeInTheDocument()
    expect(revokeCertificate).toHaveBeenCalledTimes(2)
    expect(leaving()).toBe(false)
  })

  it('stays put during a run, without offering to leave, and moves freely after it', async () => {
    const held = deferred<typeof done>()
    vi.mocked(listAllIssued).mockResolvedValue(many(1))
    vi.mocked(revokeCertificate).mockReturnValue(held.promise)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    const here = router.state.location
    for (const to of [() => router.navigate('/before'), () => router.navigate(-1), () => router.navigate('/institution/i1/certificates')]) {
      await act(to)
      expect(router.state.location.pathname + router.state.location.search).toBe(here.pathname + here.search)
    }
    expect(screen.queryByRole('button', { name: 'ออกจากหน้านี้' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' })).toBeInTheDocument()
    await act(async () => { held.resolve(done) })
    await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })
    await act(() => router.navigate('/before'))
    expect(router.state.location.pathname).toBe('/before')
  })

  it('a double press starts one run', async () => {
    const identity = deferred<boolean>()
    ensure.mockReset().mockReturnValue(identity.promise)
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    await user.click(screen.getByRole('button', { name: /เพิกถอนเกียรติบัตร$/ }))
    await act(async () => { identity.resolve(true) })
    expect(await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(vi.mocked(revokeCertificate).mock.calls.map((c) => c[0])).toEqual(['m0', 'm1'])
  })

  it.each(['chain_pending', 'network_error', 'internal_error'])('%s is an unknown outcome: not called still valid, not left ticked', async (code) => {
    vi.mocked(listAllIssued).mockResolvedValue(many(1))
    vi.mocked(revokeCertificate).mockResolvedValue({ ok: false, code })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    const box = await screen.findByRole('dialog', { name: 'ยังไม่ทราบผลการเพิกถอนบางใบ' })
    expect(box).toHaveTextContent('ยังไม่ทราบผล 1 ใบ: คน 0')
    expect(box).toHaveTextContent('ตรวจสอบสถานะอีกครั้ง')
    expect(box).not.toHaveTextContent('ยังมีผลอยู่')
    expect(screen.queryByText(/เลือกแล้ว/)).toBeNull()
  })

  it('separates success, known failure and unknown', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(3))
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'not_revocable' }).mockResolvedValueOnce({ ok: false, code: 'chain_pending' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    const box = await screen.findByRole('dialog', { name: 'ยังไม่ทราบผลการเพิกถอนบางใบ' })
    expect(box).toHaveTextContent('สำเร็จ 1 ใบ ไม่สำเร็จ 1 ใบ')
    expect(box).toHaveTextContent(`${msgOf('not_revocable').title}: คน 1`)
    expect(box).toHaveTextContent('ยังไม่ทราบผล 1 ใบ: คน 2')
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 1' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 2' })).not.toBeChecked()
  })

  it('confirms again when identity runs out mid-run, resends that one once and carries on', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(3))
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'reauth_required' }).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    expect(await screen.findByText(/เพิกถอน 3 ใบ ใครตรวจสอบ/)).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(2)
    expect(vi.mocked(revokeCertificate).mock.calls.map((c) => c[0])).toEqual(['m0', 'm1', 'm1', 'm2'])
  })

  it('unlocks after a send that throws: that one is unknown and earlier results are kept', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(3))
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    const box = await screen.findByRole('dialog', { name: 'ยังไม่ทราบผลการเพิกถอนบางใบ' })
    expect(box).toHaveTextContent('สำเร็จ 2 ใบ ไม่สำเร็จ 0 ใบ')
    expect(box).toHaveTextContent('ยังไม่ทราบผล 1 ใบ: คน 1')
    expect(leaving()).toBe(false)
  })

  it('unlocks when confirming identity throws, having sent nothing', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(1))
    ensure.mockReset().mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ยกเลิก' })).toBeEnabled()
    expect(revokeCertificate).not.toHaveBeenCalled()
    expect(leaving()).toBe(false)
  })

  it('one with an unknown outcome cannot be ticked while the list is still old', async () => {
    vi.mocked(listAllIssued).mockResolvedValueOnce(many(2)).mockReturnValue(new Promise(() => {}))
    vi.mocked(revokeCertificate).mockResolvedValueOnce({ ok: false, code: 'chain_pending' }).mockResolvedValueOnce(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await sendAll(user)
    await screen.findByRole('dialog', { name: 'ยังไม่ทราบผลการเพิกถอนบางใบ' })
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 0' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' })).toBeDisabled()
  })

  it('moves focus to the activity heading when the ticked bar goes away', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await user.click(screen.getByRole('button', { name: 'ล้างที่เลือก' }))
    const heading = screen.getByRole('heading', { level: 1, name: 'ค่ายวิทย์' })
    expect(heading).toHaveFocus()
    await sendAll(user)
    const box = await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })
    await user.click(within(box).getByRole('button', { name: 'ปิด' }))
    expect(heading).toHaveFocus()
  })
})

describe('a retry that outlives its panel', () => {
  const start = async () => {
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    return user
  }
  it('does not close the panel of another certificate', async () => {
    let answer!: (r: Awaited<ReturnType<typeof retryCertificate>>) => void
    vi.mocked(retryCertificate).mockReturnValue(new Promise((r) => { answer = r }))
    const user = await start()
    await user.click(within(screen.getByRole('dialog', { name: 'สมชาย ดีมาก' })).getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: 'สมหญิง ใจดี' }))
    await act(async () => { answer({ ok: false, code: 'network_error' }) })
    expect(screen.getByRole('dialog', { name: 'สมหญิง ใจดี' })).toBeInTheDocument()
  })
  it('reports and frees the button when the call throws', async () => {
    vi.mocked(retryCertificate).mockRejectedValue(new Error('boom'))
    await start()
    expect(await screen.findByRole('dialog', { name: 'เชื่อมต่อไม่สำเร็จ' })).toBeInTheDocument()
  })
})
