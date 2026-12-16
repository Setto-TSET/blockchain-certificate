import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { issueCertificate, previewCertificate, retryCertificate } from '../../services/certificates'
import { listRecipients } from '../../services/members'
import { uploadImage } from '../../services/images'
import { BatchIssuePage } from './BatchIssuePage'

vi.mock('../../services/certificates', () => ({
  issueCertificate: vi.fn(),
  retryCertificate: vi.fn(),
  previewCertificate: vi.fn(),
  CERT_TEMPLATES: ['classic', 'modern', 'minimal', 'award'],
}))
vi.mock('../../services/members', () => ({ listRecipients: vi.fn() }))
vi.mock('../../services/images', () => ({ uploadImage: vi.fn() }))
vi.mock('../../services/institutions', () => ({
  getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'approved' }),
}))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/institution/i1/jobs']}>
        <Routes><Route path="/institution/:instId/*" element={<BatchIssuePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const csvFile = (text: string) => new File([`\uFEFF${text}`], 'รายชื่อ.csv', { type: 'text/csv' })
const ok = (id: string) => ({ ok: true as const, data: { id, cert_uid: '0x', status: 'verified' as const, tx_hash: '0x1', cid: 'bafy' } })
type User = ReturnType<typeof userEvent.setup>
const next = (user: User, name = 'ถัดไป') => user.click(screen.getByRole('button', { name }))

const PEOPLE = [
  { user_id: 'p1', name: 'สมหญิง ใจดี', email: 'S@X.th', avatar_url: null, member_role: 'member' as const, verified: true },
  { user_id: 'p2', name: 'สมชาย ดีมาก', email: 'b@x.th', avatar_url: null, member_role: 'member' as const, verified: false },
  { user_id: 'p3', name: 'อ.มานะ', email: 'mana@x.th', avatar_url: null, member_role: 'issuer' as const, verified: true },
]

/** ① activity + template → ② tick p1, p2 → ③ review with the first person's preview → confirm → ④ run. */
async function pickAndReachRun(user: User) {
  await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
  await user.selectOptions(screen.getByLabelText('ประเภท'), 'award')
  await user.click(screen.getByRole('radio', { name: /ทันสมัย/ }))
  await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), 'ดร.สมศักดิ์')
  await next(user)
  await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await user.click(screen.getByLabelText('เลือก สมชาย ดีมาก'))
  expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('2/50')
  await next(user)
  await screen.findByRole('heading', { name: 'ตรวจทานและดูตัวอย่าง' })
  expect(screen.getByText('2 ใบ (1 คน 1 ใบ)')).toBeInTheDocument()
  expect(await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')).toBeInTheDocument()
  expect(previewCertificate).toHaveBeenCalledWith(expect.objectContaining({ recipient_name: 'สมหญิง ใจดี', activity_name: 'ค่ายวิทย์', template: 'modern' }))
  await next(user, 'ยืนยันและออกเกียรติบัตร')
  await screen.findByRole('heading', { name: 'ความคืบหน้า' })
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listRecipients).mockResolvedValue(PEOPLE)
  vi.mocked(previewCertificate).mockResolvedValue({ ok: true, data: new Blob(['%PDF'], { type: 'application/pdf' }) })
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

describe('BatchIssuePage (งานออกเกียรติบัตรหลายใบ)', () => {
  it('happy path + one failed row retried with the same idempotency key', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: false, code: 'issue_failed' })
      .mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)

    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'สถานะรายแถว' })).getAllByRole('listitem')
    expect(within(rows[0]!).getByText('สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ไม่สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ออกเกียรติบัตรไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(ensure).toHaveBeenCalledTimes(1) // the confirm step only; the run reuses that confirmation

    const calls = vi.mocked(issueCertificate).mock.calls.map((c) => c[0])
    expect(calls[0]).toMatchObject({
      institution_id: 'i1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'award',
      template: 'modern', signer_name: 'ดร.สมศักดิ์',
    })
    expect(calls[1]).toMatchObject({ student_email: 'b@x.th', recipient_name: 'สมชาย ดีมาก', category: 'award', activity_name: 'ค่ายวิทย์' })
    expect(calls[0]!.idempotency_key).not.toBe(calls[1]!.idempotency_key)
    expect(vi.mocked(issueCertificate).mock.calls[0]?.[1]).toBeUndefined() // system-generated file, no upload

    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้งเฉพาะที่ไม่สำเร็จ (1)' }))
    await vi.waitFor(() => expect(within(rows[1]!).getByText('สำเร็จ')).toBeInTheDocument())
    expect(issueCertificate).toHaveBeenCalledTimes(3)
    expect(vi.mocked(issueCertificate).mock.calls[2]![0].idempotency_key).toBe(calls[1]!.idempotency_key)
    expect(screen.queryByRole('button', { name: /ลองอีกครั้งเฉพาะที่ไม่สำเร็จ/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'ดูเอกสารที่อัปโหลด' })).toHaveAttribute('href', '/institution/i1/issued')
  })

  it('a replayed key whose certificate failed on chain goes to retry-chain-tx', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'failed', tx_hash: null, cid: 'bafy' } })
    vi.mocked(retryCertificate).mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(retryCertificate).toHaveBeenCalledWith('c2')
    expect(screen.queryByText('ไม่สำเร็จ')).toBeNull()
  })

  it('reauth expiring mid-run asks again and resends the same row', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
      .mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(2)
    const keys = vi.mocked(issueCertificate).mock.calls.map((c) => c[0].idempotency_key)
    expect(keys[2]).toBe(keys[1])
  })

  it('needs an activity name, then at least one recipient', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    expect(await screen.findByText('ข้อมูลกิจกรรมยังไม่ถูกต้อง')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
    await next(user)
    expect(await screen.findByText('ยังไม่ได้เลือกผู้รับ')).toBeInTheDocument()
  })

  it('search filters the members and "เลือกทั้งหมดที่แสดง" ticks only what is shown', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await user.type(await screen.findByLabelText('ค้นหาผู้รับ'), 'มานะ')
    expect(screen.queryByLabelText('เลือก สมหญิง ใจดี')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'เลือกทั้งหมดที่แสดง' }))
    expect(screen.getByLabelText('เลือก อ.มานะ')).toBeChecked()
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
  })

  it('people outside the institution can be added from a CSV (name + email only)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
    await user.upload(screen.getByLabelText('เลือกไฟล์ CSV'), csvFile('recipient_name,student_email\nแขกรับเชิญ,guest@x.th\n'))
    expect(await screen.findByText('แขกรับเชิญ')).toBeInTheDocument()
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
  })

  it('แบบเกียรติบัตรของสถาบัน: needs an uploaded design before step ② (D-068)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'แบบเกียรติบัตรของสถาบัน' }))
    expect(screen.queryByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)')).not.toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังไม่มีแบบเกียรติบัตร')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'เลือกผู้รับ' })).not.toBeInTheDocument()
  })

  it('แบบเกียรติบัตรของสถาบัน: the uploaded design and name position go to the preview and to every certificate (D-068)', async () => {
    const url = 'http://127.0.0.1:54321/storage/v1/object/public/public-images/institutions/i1/backgrounds/a.png'
    vi.mocked(uploadImage).mockResolvedValue({ ok: true, data: { url } })
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const custom = { background_url: url, name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'แบบเกียรติบัตรของสถาบัน' }))
    await user.upload(screen.getByLabelText('อัปโหลดแบบเกียรติบัตร'), new File(['x'], 'bg.png', { type: 'image/png' }))
    expect(uploadImage).toHaveBeenCalledWith({ kind: 'cert_background', institution_id: 'i1' }, expect.any(File))
    await screen.findByRole('group', { name: 'ตำแหน่งชื่อผู้รับ' })
    await next(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    await next(user)
    await screen.findByRole('heading', { name: 'ตรวจทานและดูตัวอย่าง' })
    expect(screen.getByText('แบบเกียรติบัตรของสถาบัน')).toBeInTheDocument()
    expect(screen.queryByText('ผู้ลงนาม')).not.toBeInTheDocument()
    await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')
    expect(previewCertificate).toHaveBeenCalledWith(expect.objectContaining({ recipient_name: 'สมหญิง ใจดี', custom }))
    await next(user, 'ยืนยันและออกเกียรติบัตร')
    await screen.findByRole('heading', { name: 'ความคืบหน้า' })
    await vi.waitFor(() => expect(issueCertificate).toHaveBeenCalledWith(expect.objectContaining({ student_email: 's@x.th', custom })))
  })
})
