import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { issueCertificate, retryCertificate } from '../../services/certificates'
import { BatchIssuePage } from './BatchIssuePage'

vi.mock('../../services/certificates', () => ({
  issueCertificate: vi.fn(),
  retryCertificate: vi.fn(),
  previewCertificate: vi.fn(),
  CERT_TEMPLATES: ['classic', 'modern', 'minimal', 'award'],
}))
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

async function uploadAndReachRun(user: User, csv: string) {
  await user.upload(await screen.findByLabelText('เลือกไฟล์ CSV'), csvFile(csv))
  expect(await screen.findByText(/2 แถว/)).toBeInTheDocument()
  await next(user)
  await screen.findByRole('heading', { name: 'ตรวจสอบข้อมูล' })
  await next(user)
  await screen.findByRole('heading', { name: 'เลือกแม่แบบเกียรติบัตร' })
  await user.click(screen.getByRole('radio', { name: /ทันสมัย/ }))
  await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), 'ดร.สมศักดิ์')
  await next(user)
  await screen.findByRole('heading', { name: 'ตรวจทาน' })
  expect(screen.getByText('2 ใบ')).toBeInTheDocument()
  expect(screen.getByText('ทันสมัย')).toBeInTheDocument()
  await next(user)
  await screen.findByRole('heading', { name: 'ยืนยันตัวตน' })
  await next(user, 'ออกเกียรติบัตร')
  await screen.findByRole('heading', { name: 'ความคืบหน้า' })
}

const CSV = 'ชื่อ-นามสกุลผู้รับ,อีเมลผู้รับ,ชื่อกิจกรรม,ประเภท\r\nสมหญิง ใจดี,S@X.th,ค่ายวิทย์,รางวัล\r\nสมชาย ดีมาก,b@x.th,ค่ายวิทย์,\r\n'

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
})

describe('BatchIssuePage (งานออกเกียรติบัตรหลายใบ)', () => {
  it('happy path + one failed row retried with the same idempotency key', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: false, code: 'issue_failed' })
      .mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await uploadAndReachRun(user, CSV)

    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'สถานะรายแถว' })).getAllByRole('listitem')
    expect(within(rows[0]!).getByText('สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ไม่สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ออกเกียรติบัตรไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(ensure).toHaveBeenCalledTimes(1) // step ⑤ only; the run reuses that confirmation

    const calls = vi.mocked(issueCertificate).mock.calls.map((c) => c[0])
    expect(calls[0]).toMatchObject({
      institution_id: 'i1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'award',
      template: 'modern', signer_name: 'ดร.สมศักดิ์',
    })
    expect(calls[1]).toMatchObject({ student_email: 'b@x.th', category: 'activity' })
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
    await uploadAndReachRun(user, CSV)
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
    await uploadAndReachRun(user, CSV)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(2)
    const keys = vi.mocked(issueCertificate).mock.calls.map((c) => c[0].idempotency_key)
    expect(keys[2]).toBe(keys[1])
  })

  it('blocks the review step on row errors and duplicates until they are fixed inline or removed', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.upload(await screen.findByLabelText('เลือกไฟล์ CSV'),
      csvFile('recipient_name,student_email,activity_name\nสมหญิง,not-an-email,ค่าย\nสมชาย,b@x.th,ค่าย\nสมชาย ซ้ำ,B@x.th,ค่าย\n'))
    await next(user)
    await screen.findByRole('heading', { name: 'ตรวจสอบข้อมูล' })
    expect(screen.getByText(/ต้องแก้/, { selector: 'p[aria-live]' })).toHaveTextContent('ต้องแก้ 2 แถว')
    expect(screen.getByText('รายการซ้ำกับแถวที่ 2')).toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังมีแถวที่ต้องแก้')).toBeInTheDocument()

    const first = screen.getByRole('listitem', { name: /แถวที่ 1/ })
    const email = within(first).getByLabelText('อีเมลผู้รับ')
    await user.clear(email)
    await user.type(email, 'a@x.th')
    await user.click(screen.getByRole('button', { name: 'ลบแถวที่ 3' }))
    expect(screen.getByText(/ข้อมูลครบทุกแถว/)).toBeInTheDocument()
    await next(user)
    expect(await screen.findByRole('heading', { name: 'เลือกแม่แบบเกียรติบัตร' })).toBeInTheDocument()
  })

  it('rejects a file with too many rows or the wrong type with a clear message', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderPage()
    const many = Array.from({ length: 51 }, (_, i) => `คน ${i},p${i}@x.th,ค่าย`).join('\n')
    await user.upload(await screen.findByLabelText('เลือกไฟล์ CSV'), csvFile(`recipient_name,student_email,activity_name\n${many}`))
    expect(await screen.findByText('รายชื่อเกิน 50 แถว')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('เลือกไฟล์ CSV'), new File(['x'], 'list.xlsx'))
    expect(await screen.findByText('ไม่รองรับไฟล์ชนิดนี้')).toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังไม่ได้เลือกไฟล์ CSV')).toBeInTheDocument()
  })
})
