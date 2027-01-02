import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { parseCode, verifyBatch, verifyCertificate, type VerifyResult } from '../../services/verify'
import { previewOf } from './verify/preview'
import { VerifyPage } from './VerifyPage'
import { VerifyTool } from './VerifyTool'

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
    issued_at: '2026-10-01T00:00:00Z', expires_at: null, original_ticket: 'ticket',
  },
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/">test-home</Link>
        <Link to="/verify">test-verify</Link>
        <Link to="/verify#main">test-skip</Link>
        <Routes>
          <Route path="/" element={<p>HOME</p>} />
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
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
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
    expect(screen.getByText(/จากเจ้าของ/)).toBeInTheDocument()
    // The answer takes the page over: the keyboard is on it and the form is gone.
    expect(screen.getByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' })).toHaveFocus()
    expect(screen.queryByLabelText('รหัสตรวจสอบเกียรติบัตร')).not.toBeInTheDocument()
  })

  it('refuses a malformed code without calling the API', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), 'not-a-code')
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(verifyCertificate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('รหัสตรวจสอบเกียรติบัตรไม่ถูกต้อง')
  })

  it('an empty code asks for the code instead of calling it invalid', async () => {
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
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
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
  })

  it('shows a chain being joined beside what it is doing, and takes it away with the answer', async () => {
    let answer!: (r: Awaited<ReturnType<typeof verifyBatch>>) => void
    vi.mocked(verifyBatch).mockReturnValue(new Promise((r) => { answer = r }))
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    const said = await screen.findByText('กำลังตรวจสอบกับบล็อกเชน…', undefined, { timeout: 8000 })
    expect(said.closest('[role="status"]')!.querySelectorAll('.chain-lit')).toHaveLength(3)
    answer({ ok: true, data: { hashes: [verified], ids: [] } })
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeInTheDocument()
    expect(document.querySelector('.chain-lit')).toBeNull()
  })

  it('refuses files that are neither PDF, image nor ZIP without calling the API', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['hello'], 'note.txt', { type: 'text/plain' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่มีไฟล์ที่ตรวจสอบได้')
    expect(verifyBatch).not.toHaveBeenCalled()
  })

  it('shows API errors from the message catalogue', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: false, code: 'captcha_failed' })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), UID)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ')
  })

  it('"ลองอีกครั้ง" checks the same file again without choosing it twice', async () => {
    vi.mocked(verifyBatch).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValueOnce({ ok: true, data: { hashes: [verified], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    expect(await screen.findByRole('alert', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('ไม่พบข้อมูล', { selector: 'h1' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
    expect(vi.mocked(verifyBatch).mock.calls[1]![0]).toEqual(vi.mocked(verifyBatch).mock.calls[0]![0])
  })

  it('"ตรวจสอบใบอื่น" clears the answer and puts the keyboard back on the file field', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    await user.click(await screen.findByRole('button', { name: 'ตรวจสอบใบอื่น' }, { timeout: 8000 }))
    expect(screen.getByLabelText(FILE_LABEL)).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'ตรวจสอบแล้ว' })).not.toBeInTheDocument()
  })

  it('a header link to /verify starts over; the skip link keeps the answer', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'test-skip' }))
    expect(screen.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'test-verify' }))
    expect(screen.getByLabelText(FILE_LABEL)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'ตรวจสอบแล้ว' })).not.toBeInTheDocument()
  })

  it('a failed check leaves the keyboard on "ลองอีกครั้ง", or on the file field when retrying cannot help', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
    expect(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }, { timeout: 8000 })).toHaveFocus()
    // Dropped, so the keyboard is not already on the field.
    fireEvent.drop(screen.getByLabelText(FILE_LABEL), { dataTransfer: { files: [new File(['hello'], 'note.txt', { type: 'text/plain' })] } })
    expect(await screen.findByText('ไม่มีไฟล์ที่ตรวจสอบได้')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(FILE_LABEL)).toHaveFocus())
  })

  it('a file dropped on the art beside the box is checked too, and the art hears about it', async () => {
    let answer: (r: Awaited<ReturnType<typeof verifyBatch>>) => void = () => {}
    vi.mocked(verifyBatch).mockImplementationOnce(() => new Promise((r) => { answer = r }))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><VerifyTool art={(s) => <p>{s.busy ? 'art busy' : s.takesFiles ? 'art waits for a file' : 'art rests'}</p>} /></MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    expect(screen.getByText('art rests')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'เลือกไฟล์แทน' }))
    fireEvent.drop(screen.getByText('art waits for a file'), { dataTransfer: { files: [new File(['%PDF-1.7 x'], 'cert.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByText('art busy')).toBeInTheDocument()
    await waitFor(() => expect(verifyBatch).toHaveBeenCalledOnce(), { timeout: 8000 })
    act(() => answer({ ok: true, data: { hashes: [verified], ids: [] } }))
    expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeInTheDocument()
  })

  it('"ตรวจสอบใบอื่น" after a code check returns to the file field', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: true, data: verified })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), ID)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    await user.click(await screen.findByRole('button', { name: 'ตรวจสอบใบอื่น' }))
    expect(screen.getByLabelText(FILE_LABEL)).toHaveFocus()
    expect(screen.queryByLabelText('รหัสตรวจสอบเกียรติบัตร')).not.toBeInTheDocument()
  })

  it('several files: the worst comes first and is open, the rest are closed', async () => {
    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified, { ...verified, status: 'revoked' }], ids: [] } })
    const user = userEvent.setup()
    renderAt('/verify')
    await user.upload(screen.getByLabelText(FILE_LABEL), [new File(['%PDF-1.7 a'], 'good.pdf'), new File(['%PDF-1.7 b'], 'bad.pdf')])
    expect(await screen.findByRole('heading', { level: 1, name: 'ผลการตรวจสอบ 2 ไฟล์' }, { timeout: 8000 })).toHaveFocus()
    const rows = screen.getAllByRole('heading', { level: 2 }).map((h) => within(h).getByRole('button'))
    expect(rows.map((r) => [r.textContent, r.getAttribute('aria-expanded')])).toEqual([['bad.pdf ถูกเพิกถอน', 'true'], ['good.pdf ตรวจสอบแล้ว', 'false']])
    await user.click(rows[1]!)
    expect(rows[1]).toHaveAttribute('aria-expanded', 'true')
  })

  it('an answer that arrives after leaving the page changes nothing', async () => {
    let answer: (r: Awaited<ReturnType<typeof verifyCertificate>>) => void = () => {}
    vi.mocked(verifyCertificate).mockImplementationOnce(() => new Promise((r) => { answer = r }))
    const user = userEvent.setup()
    renderAt('/verify')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), ID)
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    await waitFor(() => expect(verifyCertificate).toHaveBeenCalled())
    await user.click(screen.getByRole('link', { name: 'test-home' }))
    await act(async () => { answer({ ok: true, data: verified }) })
    expect(screen.getByText('HOME')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'ตรวจสอบแล้ว' })).not.toBeInTheDocument()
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
    // The owner hides the name, so no picture of it either. Give a wrong request the time to be made and shown.
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(previewOf).not.toHaveBeenCalled()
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
    // The next certificate starts at /verify, not at this link.
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบใบอื่น' }))
    expect(screen.getByLabelText('ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)')).toHaveFocus()
  })

  it('a second failed "ลองอีกครั้ง" keeps the keyboard on the button; the first load does not take it', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: false, code: 'rate_limited' })
    const user = userEvent.setup()
    renderAt(`/verify/${ID}`)
    const first = await screen.findByRole('button', { name: 'ลองอีกครั้ง' })
    expect(document.body).toHaveFocus()
    // Held back, so the button really goes away while the link is checked.
    let answer: (r: Awaited<ReturnType<typeof verifyCertificate>>) => void = () => {}
    vi.mocked(verifyCertificate).mockImplementationOnce(() => new Promise((r) => { answer = r }))
    await user.click(first)
    await waitFor(() => expect(first).not.toBeInTheDocument())
    await act(async () => { answer({ ok: false, code: 'rate_limited' }) })
    const second = await screen.findByRole('button', { name: 'ลองอีกครั้ง' })
    await waitFor(() => expect(second).toHaveFocus())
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
