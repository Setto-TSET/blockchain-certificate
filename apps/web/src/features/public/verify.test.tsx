import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { parseCode, verifyCertificate, type VerifyResult } from '../../services/verify'
import { VerifyPage } from './VerifyPage'

vi.mock('../../services/verify', async (orig) => ({
  ...(await orig<typeof import('../../services/verify')>()),
  verifyCertificate: vi.fn(),
}))

const ID = '3f0c2b1a-1111-4222-8333-444455556666'
const UID = `0x${'ab'.repeat(32)}`

const verified: VerifyResult = {
  status: 'verified',
  chain: { issuer: '0xIssuer', issued_at: '2026-10-01T00:00:00Z', revoked: false, contract_address: '0xContract' },
  certificate: {
    id: ID, cert_uid: UID, activity_name: 'ค่ายพัฒนาทักษะการเขียนโปรแกรม', recipient_name: 'ธนกร ใจดี',
    institution: { name: 'วิทยาลัยตัวอย่าง', logo_url: null }, issued_by_name: 'สุดารัตน์ วงศ์ศรี',
    issued_at: '2026-10-01T00:00:00Z', expires_at: null, ipfs_cid: 'bafyexample', tx_hash_issue: '0xtx', tx_hash_revoke: null,
  },
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/verify/:id" element={<VerifyPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('parseCode', () => {
  it('accepts the link id, the on-chain code, and a pasted verify link', () => {
    expect(parseCode(` ${ID.toUpperCase()} `)).toEqual({ id: ID })
    expect(parseCode(UID.toUpperCase().replace('0X', '0x'))).toEqual({ cert_uid: UID })
    expect(parseCode(`https://certchain.example/verify/${ID}`)).toEqual({ id: ID })
  })
  it('refuses anything else', () => {
    for (const bad of ['', 'abc', '0x1234', `${ID}x`, 'https://evil.example/verify/not-an-id']) expect(parseCode(bad)).toBeNull()
  })
})

describe('/verify', () => {
  it('checks a typed code and shows the result with certificate facts', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: true, data: verified })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), ID)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).toHaveBeenCalledWith({ id: ID }, '')
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeInTheDocument()
    expect(screen.getByText('ค่ายพัฒนาทักษะการเขียนโปรแกรม')).toBeInTheDocument()
    expect(screen.getByText('วิทยาลัยตัวอย่าง')).toBeInTheDocument()
    // D-033: the CID comes from the certificate row, not the chain
    expect(screen.getByRole('link', { name: 'bafyexample' })).toHaveAttribute('href', expect.stringMatching(/\/bafyexample$/))
  })

  it('refuses a malformed code without calling the API', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), 'not-a-code')
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('รหัสตรวจสอบเกียรติบัตรไม่ถูกต้อง')
  })

  it('uploads a PDF and shows "ไม่พบข้อมูล" for an unknown file', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: true, data: { status: 'unverified', chain: null, certificate: null } })
    const user = userEvent.setup()
    renderAt('/verify')
    const pdf = new File(['%PDF-1.7 x'], 'cert.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('ไฟล์เกียรติบัตร (PDF ไม่เกิน 4 MB)'), pdf)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).toHaveBeenCalledWith({ file: pdf }, '')
    expect(await screen.findByRole('heading', { name: 'ไม่พบข้อมูล' })).toBeInTheDocument()
    expect(screen.queryByText('รายละเอียดทางเทคนิค')).not.toBeInTheDocument()
  })

  it('asks for a file before calling the API', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้เลือกไฟล์')
  })

  it('shows API errors from the message catalogue', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: false, code: 'captcha_failed' })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), UID)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ')
  })
})

describe('/verify/:id', () => {
  it('checks once on open and shows a revoked certificate', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({
      ok: true,
      data: { ...verified, status: 'revoked', chain: { ...verified.chain!, revoked: true }, certificate: { ...verified.certificate!, tx_hash_revoke: '0xrevoke' } },
    })
    renderAt(`/verify/${ID}`)
    expect(await screen.findByRole('heading', { name: 'ถูกเพิกถอน' })).toBeInTheDocument()
    expect(verifyCertificate).toHaveBeenCalledTimes(1)
    expect(verifyCertificate).toHaveBeenCalledWith({ id: ID }, '')
    expect(screen.getByRole('link', { name: /0xrevoke/ })).toHaveAttribute('href', expect.stringContaining('/tx/0xrevoke'))
  })

  it('"ลองอีกครั้ง" checks the link again after an error', async () => {
    vi.mocked(verifyCertificate).mockResolvedValueOnce({ ok: false, code: 'rate_limited' }).mockResolvedValueOnce({ ok: true, data: verified })
    const user = userEvent.setup()
    renderAt(`/verify/${ID}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('ทำรายการถี่เกินไป')
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeInTheDocument()
    expect(verifyCertificate).toHaveBeenCalledTimes(2)
  })

  it('a bad id in the link shows the code error and never calls the API', async () => {
    renderAt('/verify/not-an-id')
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสตรวจสอบเกียรติบัตรไม่ถูกต้อง')
    expect(verifyCertificate).not.toHaveBeenCalled()
  })
})
