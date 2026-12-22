import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { parseCode, verifyBatch, verifyCertificate, type VerifyResult } from '../../services/verify'
import { VerifyPage } from './VerifyPage'

vi.mock('../../services/verify', async (orig) => ({
  ...(await orig<typeof import('../../services/verify')>()),
  verifyCertificate: vi.fn(),
  verifyBatch: vi.fn(),
}))
// jsdom has no canvas, so pdf.js and image decoding fail and only the file hash is checked (the real decoding is
// covered by Playwright, e2e/verify-files.spec.ts).
vi.mock('./verify/preview', () => ({ previewOf: vi.fn(async () => 'data:image/jpeg;base64,AA') }))
vi.mock('./verify/raster', () => ({ decode: () => Promise.reject(new Error('no canvas')) }))

const ID = '3f0c2b1a-1111-4222-8333-444455556666'
const UID = `0x${'ab'.repeat(32)}`

const verified: VerifyResult = {
  status: 'verified',
  chain: { issued_at: '2026-10-01T00:00:00Z', revoked: false, doc_hash: 'ab'.repeat(32) },
  certificate: {
    activity_name: 'ค่ายพัฒนาทักษะการเขียนโปรแกรม', recipient_name: 'ธนกร ใจดี',
    institution: { name: 'วิทยาลัยตัวอย่าง', logo_url: null }, issued_by_name: 'สุดารัตน์ วงศ์ศรี',
    issued_at: '2026-10-01T00:00:00Z', expires_at: null, ipfs_cid: 'bafyexample',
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
    // D-080, D-081: a picture with the codes blurred, but no file and no codes
    expect(await screen.findByRole('img', { name: /ภาพตัวอย่างเกียรติบัตร/ })).toBeInTheDocument()
    expect(screen.queryByText('รายละเอียดทางเทคนิค')).not.toBeInTheDocument()
    expect(document.body.innerHTML).not.toContain('bafyexample')
    expect(screen.queryByText(/ดาวน์โหลดต้นฉบับ/)).not.toBeInTheDocument()
    expect(screen.getByText(/ขอลิงก์แชร์จากเจ้าของเกียรติบัตร/)).toBeInTheDocument()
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

  it('an empty code asks for the code instead of calling it invalid', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกรหัส')
    expect(document.title).toBe('ตรวจสอบเกียรติบัตร · CertChain')
  })

  const FILE_LABEL = 'ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)'

  it('hashes the PDF in the browser, sends only the hash, and shows "ไม่พบข้อมูล" for an unknown file', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [{ status: 'unverified', chain: null, certificate: null }], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    const pdf = new File(['%PDF-1.7 x'], 'cert.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText(FILE_LABEL), pdf)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(await screen.findByRole('heading', { name: 'ไม่พบข้อมูล' }, { timeout: 8000 })).toBeInTheDocument()
    const [body] = vi.mocked(verifyBatch).mock.calls[0]!
    expect(body.ids).toEqual([])
    expect(body.doc_hashes).toHaveLength(1)
    expect(body.doc_hashes[0]).toMatch(/^[0-9a-f]{64}$/)
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(screen.queryByText('รายละเอียดทางเทคนิค')).not.toBeInTheDocument()
  })

  it('the original file (hash on chain) gets the ✅ card', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
  })

  it('refuses files that are neither PDF, image nor ZIP without calling the API', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['hello'], 'note.txt', { type: 'text/plain' }))
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่มีไฟล์ที่ตรวจสอบได้')
    expect(verifyBatch).not.toHaveBeenCalled()
  })

  it('asks for a file before calling the API', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(verifyBatch).not.toHaveBeenCalled()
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
      data: { ...verified, status: 'revoked', chain: { ...verified.chain!, revoked: true }, certificate: { ...verified.certificate!, recipient_name: null } },
    })
    renderAt(`/verify/${ID}`)
    expect(await screen.findByRole('heading', { name: 'ถูกเพิกถอน' }, { timeout: 8000 })).toBeInTheDocument()
    expect(verifyCertificate).toHaveBeenCalledTimes(1)
    expect(verifyCertificate).toHaveBeenCalledWith({ id: ID }, '')
    // The owner hides the name, so no picture of it either.
    expect(screen.queryByRole('img', { name: /ภาพตัวอย่างเกียรติบัตร/ })).not.toBeInTheDocument()
  })

  it('"ลองอีกครั้ง" checks the link again after an error', async () => {
    vi.mocked(verifyCertificate).mockResolvedValueOnce({ ok: false, code: 'rate_limited' }).mockResolvedValueOnce({ ok: true, data: verified })
    const user = userEvent.setup()
    renderAt(`/verify/${ID}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('ทำรายการถี่เกินไป')
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
    expect(verifyCertificate).toHaveBeenCalledTimes(2)
  })

  it('a bad id in the link shows the code error and never calls the API', async () => {
    renderAt('/verify/not-an-id')
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสตรวจสอบเกียรติบัตรไม่ถูกต้อง')
    expect(verifyCertificate).not.toHaveBeenCalled()
    // Not a dead end: the code form opens with the bad id filled in to fix.
    expect(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร')).toHaveValue('not-an-id')
    expect(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' })).toBeInTheDocument()
  })
})
