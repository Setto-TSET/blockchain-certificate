import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { issueCertificate, listIssued, previewCertificate, revokeCertificate } from '../../services/certificates'
import { IssuedPage } from './IssuedPage'
import { IssuePage } from './IssuePage'
import { RevokePage } from './RevokePage'
import { getInstitution } from '../../services/institutions'

vi.mock('../../services/certificates', () => ({
  PAGE_SIZE: 20,
  listIssued: vi.fn(),
  issueCertificate: vi.fn(),
  retryCertificate: vi.fn(),
  revokeCertificate: vi.fn(),
  previewCertificate: vi.fn(),
  CERT_TEMPLATES: ['classic', 'modern', 'minimal', 'award'],
}))
vi.mock('../../services/institutions', () => ({
  getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'approved' }),
}))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

function renderAt(path: string, el: ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/institution/:instId/*" element={el} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const cert = (over: object) => ({ id: 'c1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z', ...over })

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
})

describe('IssuedPage', () => {
  it('shows each certificate as a card; the detail popup offers share only on live ones and retry on failed', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 3, rows: [cert({}), cert({ id: 'c2', status: 'revoked', revoke_reason: 'ออกซ้ำ' }), cert({ id: 'c3', status: 'failed', activity_name: 'อบรม' })] } as never)
    const user = userEvent.setup()
    renderAt('/institution/i1/issued', <IssuedPage />)
    const cards = await screen.findAllByRole('button', { name: /สมหญิง/ })
    expect(cards).toHaveLength(3)
    expect(within(cards[0]!).getByRole('img', { name: 'ผ่านการยืนยัน' })).toBeInTheDocument()
    // D-077: the corner mark and the worded badge both name the status.
    expect(within(cards[1]!).getAllByRole('img', { name: 'ถูกเพิกถอน' }).length).toBeGreaterThan(0)
    expect(within(cards[1]!).getByText('ถูกเพิกถอน')).toBeInTheDocument()
    await user.click(cards[0]!)
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('ตรวจสอบแล้ว')).toBeInTheDocument()
    expect(within(dlg).getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
    await user.click(within(dlg).getByRole('button', { name: 'ปิด' }))
    await user.click(cards[1]!)
    expect(await screen.findByText('เหตุผล: ออกซ้ำ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })

  it('searches by activity or recipient', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 0, rows: [] } as never)
    const user = userEvent.setup()
    renderAt('/institution/i1/issued', <IssuedPage />)
    await user.type(await screen.findByLabelText('ค้นหาเอกสาร'), 'ค่าย')
    await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
    expect(await screen.findByText('ไม่พบเอกสารที่ตรงกับ “ค่าย”')).toBeInTheDocument()
    expect(listIssued).toHaveBeenLastCalledWith('i1', 0, { q: 'ค่าย' })
  })
})

describe('RevokePage (book fig 22)', () => {
  it('ดูไฟล์ previews the certificate file with its code before revoking', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 1, rows: [cert({ ipfs_cid: 'bafyfile', mime_type: 'application/pdf' })] } as never)
    const user = userEvent.setup()
    renderAt('/institution/i1/revoke', <RevokePage />)
    await user.click(await screen.findByRole('button', { name: 'ดูไฟล์ ค่ายวิทย์ ของ สมหญิง ใจดี' }))
    const dialog = screen.getByRole('dialog', { name: 'ค่ายวิทย์ · สมหญิง ใจดี' })
    expect(within(dialog).getByTitle('ไฟล์เกียรติบัตร ค่ายวิทย์').getAttribute('src')).toContain('/bafyfile')
    expect(within(dialog).getByText('c1')).toBeInTheDocument()
    expect(screen.getByLabelText('เลือก ค่ายวิทย์ ของ สมหญิง ใจดี')).not.toBeChecked() // previewing does not select
  })

  it('needs a selection and a typed "other" reason, then revokes every picked certificate after one reauth', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 2, rows: [cert({}), cert({ id: 'c2', recipient_name: 'สมชาย ดีมาก' })] } as never)
    vi.mocked(revokeCertificate).mockResolvedValue({ ok: true, data: { id: 'c1', status: 'revoked', tx_hash: '0x1' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/revoke', <RevokePage />)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอน' }))
    expect(await screen.findByText('ยังไม่ได้เลือกเกียรติบัตร')).toBeInTheDocument()
    await user.click(screen.getByLabelText('เลือก ค่ายวิทย์ ของ สมหญิง ใจดี'))
    await user.click(screen.getByLabelText('เลือก ค่ายวิทย์ ของ สมชาย ดีมาก'))
    await user.click(screen.getByLabelText('อื่น ๆ'))
    await user.click(screen.getByRole('button', { name: 'เพิกถอน (2)' }))
    expect(await screen.findByText('ยังไม่ได้ระบุเหตุผล')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ระบุเหตุผล'), 'ผู้รับขอยกเลิก')
    await user.click(screen.getByRole('button', { name: 'เพิกถอน (2)' }))
    await user.click(await screen.findByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText('เพิกถอนเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(revokeCertificate).toHaveBeenCalledWith('c1', 'ผู้รับขอยกเลิก')
    expect(revokeCertificate).toHaveBeenCalledWith('c2', 'ผู้รับขอยกเลิก')
    expect(listIssued).toHaveBeenCalledWith('i1', 0, { q: '', live: true, size: 60 })
  })

  it('sends nothing when reauth is cancelled and reports partial failures', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 2, rows: [cert({}), cert({ id: 'c2' })] } as never)
    ensure.mockResolvedValueOnce(false)
    vi.mocked(revokeCertificate).mockResolvedValueOnce({ ok: true, data: { id: 'c1', status: 'revoked', tx_hash: '0x1' } }).mockResolvedValueOnce({ ok: false, code: 'revoke_failed' })
    const user = userEvent.setup()
    renderAt('/institution/i1/revoke', <RevokePage />)
    const boxes = await screen.findAllByRole('checkbox')
    await user.click(boxes[0]!)
    await user.click(boxes[1]!)
    await user.click(screen.getByRole('button', { name: 'เพิกถอน (2)' }))
    await user.click(await screen.findByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง', { exact: false })).toBeInTheDocument()
    expect(revokeCertificate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText('เพิกถอนได้ไม่ครบทุกใบ')).toBeInTheDocument()
    expect(screen.getByText(/สำเร็จ 1 ใบ ไม่สำเร็จ 1 ใบ/)).toBeInTheDocument()
  })
})

describe('IssuePage', () => {
  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'ให้ระบบสร้างเกียรติบัตร' }))
    await user.type(screen.getByLabelText('ชื่อ-นามสกุลผู้รับ'), 'สมหญิง ใจดี')
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 'S@X.th')
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
  }

  it('retry after a failure reuses the same idempotency key', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce({ ok: false, code: 'network_error' })
      .mockResolvedValueOnce({ ok: true, data: { id: 'c1', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'bafy' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/issue', <IssuePage />)
    await fillAndSubmit(user)
    expect(await screen.findByText('เชื่อมต่อไม่สำเร็จ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('ออกเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(screen.getByText('c1')).toBeInTheDocument() // รหัสเกียรติบัตร shown for the verify page
    expect(screen.getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
    const [first, second] = vi.mocked(issueCertificate).mock.calls.map((c) => c[0])
    expect(first?.idempotency_key).toBeTruthy()
    expect(second?.idempotency_key).toBe(first?.idempotency_key)
    expect(first).toMatchObject({ institution_id: 'i1', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'activity', template: 'classic' })
    expect(vi.mocked(issueCertificate).mock.calls[0]?.[1]).toBeUndefined()
  })

  it('ให้ระบบสร้าง: picks a แม่แบบเกียรติบัตร, a signer, and shows a preview (D-050)', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    vi.mocked(previewCertificate).mockResolvedValue({ ok: true, data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    vi.mocked(issueCertificate).mockResolvedValue({ ok: true, data: { id: 'c1', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'bafy' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/issue', <IssuePage />)
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'ให้ระบบสร้างเกียรติบัตร' }))
    await user.click(screen.getByRole('radio', { name: /รางวัล/ }))
    expect(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)')).toBeDisabled()
    await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), 'ดร.สมศักดิ์')
    await user.type(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)'), 'อธิการบดี')
    await user.click(screen.getByRole('button', { name: 'ดูตัวอย่าง' }))
    expect(previewCertificate).toHaveBeenCalledWith({ institution_id: 'i1', template: 'award', activity_name: 'ค่ายวิทย์', recipient_name: undefined, signer_name: 'ดร.สมศักดิ์', signer_title: 'อธิการบดี' })
    expect(await screen.findByTitle('ตัวอย่างเกียรติบัตร')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ชื่อ-นามสกุลผู้รับ'), 'สมหญิง ใจดี')
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 's@x.th')
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('ออกเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(vi.mocked(issueCertificate).mock.calls.at(-1)?.[0]).toMatchObject({ template: 'award', signer_name: 'ดร.สมศักดิ์', signer_title: 'อธิการบดี' })
  })

  it('ให้ระบบสร้าง starts from the institution defaults (แม่แบบเกียรติบัตร page)', async () => {
    vi.mocked(getInstitution).mockResolvedValueOnce({ id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'approved', default_template: 'minimal', default_signer_name: 'ผอ.', default_signer_title: 'ผู้อำนวยการ' })
    const user = userEvent.setup()
    renderAt('/institution/i1/issue', <IssuePage />)
    await user.click(await screen.findByRole('radio', { name: 'ให้ระบบสร้างเกียรติบัตร' }))
    expect(screen.getByRole('radio', { name: /มินิมอล/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)')).toHaveValue('ผอ.')
    expect(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)')).toHaveValue('ผู้อำนวยการ')
  })

  it('upload mode (book fig 19) needs a file, then sends it with the form', async () => {
    vi.mocked(issueCertificate).mockReset().mockResolvedValue({ ok: true, data: { id: 'c1', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'bafy' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/issue', <IssuePage />)
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.type(screen.getByLabelText('ชื่อ-นามสกุลผู้รับ'), 'สมหญิง ใจดี')
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 's@x.th')
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ยังไม่ได้เลือกไฟล์เกียรติบัตร')
    const pdf = new File(['%PDF-1.4'], 'cert.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), pdf)
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('ออกเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(vi.mocked(issueCertificate).mock.calls[0]?.[1]).toBe(pdf)
  })
})
