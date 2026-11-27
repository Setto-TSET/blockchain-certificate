import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { issueCertificate, listIssued, revokeCertificate } from '../../services/certificates'
import { IssuedPage } from './IssuedPage'
import { IssuePage } from './IssuePage'

vi.mock('../../services/certificates', () => ({
  PAGE_SIZE: 20,
  listIssued: vi.fn(),
  issueCertificate: vi.fn(),
  retryCertificate: vi.fn(),
  revokeCertificate: vi.fn(),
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
  it('shows GLOSSARY statuses and only offers revoke on live certificates', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 3, rows: [cert({}), cert({ id: 'c2', status: 'revoked' }), cert({ id: 'c3', status: 'failed' })] } as never)
    renderAt('/institution/i1/issued', <IssuedPage />)
    const rows = await screen.findAllByRole('row')
    expect(within(rows[1]!).getByText('ตรวจสอบแล้ว')).toBeInTheDocument()
    expect(within(rows[1]!).getByRole('button', { name: 'เพิกถอน' })).toBeInTheDocument()
    expect(within(rows[2]!).queryByRole('button')).toBeNull()
    expect(within(rows[3]!).getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })

  it('revoke: "other" needs a typed reason, then reauth, then the API call', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 1, rows: [cert({})] } as never)
    vi.mocked(revokeCertificate).mockResolvedValue({ ok: true, data: { id: 'c1', status: 'revoked', tx_hash: '0x1' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/issued', <IssuedPage />)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอน' }))
    await user.selectOptions(screen.getByLabelText('เหตุผล', { selector: 'select' }), 'อื่น ๆ')
    await user.click(screen.getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText('ยังไม่ได้ระบุเหตุผล')).toBeInTheDocument()
    expect(revokeCertificate).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('ระบุเหตุผล'), 'ผู้รับขอยกเลิก')
    await user.click(screen.getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(ensure).toHaveBeenCalled()
    expect(revokeCertificate).toHaveBeenCalledWith('c1', 'ผู้รับขอยกเลิก')
    expect(await screen.findByText('เพิกถอนเกียรติบัตรแล้ว')).toBeInTheDocument()
  })

  it('revoke is not sent when reauth is cancelled', async () => {
    vi.mocked(listIssued).mockResolvedValue({ total: 1, rows: [cert({})] } as never)
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    renderAt('/institution/i1/issued', <IssuedPage />)
    await user.click(await screen.findByRole('button', { name: 'เพิกถอน' }))
    await user.click(screen.getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }))
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง', { exact: false })).toBeInTheDocument()
    expect(revokeCertificate).not.toHaveBeenCalled()
  })
})

describe('IssuePage', () => {
  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม/หลักสูตร'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    await user.type(await screen.findByLabelText('ชื่อ-นามสกุลผู้รับ'), 'สมหญิง ใจดี')
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 'S@X.th')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    await user.click(await screen.findByRole('button', { name: 'ออกเกียรติบัตร' }))
  }

  it('retry after a failure reuses the same idempotency key', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce({ ok: false, code: 'network_error' })
      .mockResolvedValueOnce({ ok: true, data: { id: 'c1', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'bafy' } })
    const user = userEvent.setup()
    renderAt('/institution/i1/issue', <IssuePage />)
    await fillAndSubmit(user)
    expect(await screen.findByText('เชื่อมต่อไม่สำเร็จ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ออกเกียรติบัตร' }))
    expect(await screen.findByText('ออกเกียรติบัตรแล้ว')).toBeInTheDocument()
    const [first, second] = vi.mocked(issueCertificate).mock.calls.map((c) => c[0])
    expect(first?.idempotency_key).toBeTruthy()
    expect(second?.idempotency_key).toBe(first?.idempotency_key)
    expect(first).toMatchObject({ institution_id: 'i1', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'activity' })
  })
})
