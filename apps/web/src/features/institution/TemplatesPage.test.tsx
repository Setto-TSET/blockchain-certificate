import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useNavigationType } from 'react-router-dom'
import { previewCertificate } from '../../services/certificates'
import { getInstitution, saveTemplateDefaults } from '../../services/institutions'
import { TemplatesPage } from './TemplatesPage'
import { TemplateThumb } from './templateLook'

vi.mock('../../services/certificates', () => ({
  previewCertificate: vi.fn(),
  CERT_TEMPLATES: ['classic', 'modern', 'minimal', 'award'],
}))
vi.mock('../../services/institutions', () => ({ getInstitution: vi.fn(), saveTemplateDefaults: vi.fn() }))

const inst = { id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'pending' as const, approved_at: null, logo_url: null }

function Info() { return <p>หน้าข้อมูลสถาบัน {useNavigationType()}</p> }

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/institution/i1/templates']}>
        <Routes>
          <Route path="/institution/:instId/templates" element={<TemplatesPage />} />
          <Route path="/institution/:instId/info" element={<Info />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

describe('TemplatesPage', () => {
  it('starts from the saved defaults and saves new ones (title dropped without a signer name)', async () => {
    vi.mocked(getInstitution).mockResolvedValue({ ...inst, default_template: 'modern', default_signer_name: 'ดร.สมศักดิ์', default_signer_title: 'อธิการบดี' })
    vi.mocked(saveTemplateDefaults).mockResolvedValue({ ok: true, data: { default_template: 'award', default_signer_name: null, default_signer_title: null, signature_removed: false } })
    const user = userEvent.setup()
    renderPage()
    const modern = await screen.findByRole('radio', { name: /ทันสมัย/ })
    expect(modern).toHaveAttribute('aria-checked', 'true')
    expect(within(modern).getByText('ค่าเริ่มต้น')).toBeInTheDocument()
    expect(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)')).toHaveValue('ดร.สมศักดิ์')
    expect(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)')).toHaveValue('อธิการบดี')

    await user.click(screen.getByRole('radio', { name: /รางวัล/ }))
    await user.clear(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'))
    expect(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)')).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'บันทึกค่าเริ่มต้น' }))
    expect(saveTemplateDefaults).toHaveBeenCalledWith('i1', { default_template: 'award', default_signer_name: null, default_signer_title: null })
    expect(getInstitution).toHaveBeenCalledTimes(2) // refetched after save
  })

  it('shows a server error when saving fails', async () => {
    vi.mocked(getInstitution).mockResolvedValue(inst)
    vi.mocked(saveTemplateDefaults).mockResolvedValue({ ok: false, code: 'forbidden' })
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('radio', { name: /ทางการ/ })).toHaveAttribute('aria-checked', 'true')
    await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), '  ผอ.  ')
    await user.click(screen.getByRole('button', { name: 'บันทึกค่าเริ่มต้น' }))
    expect(saveTemplateDefaults).toHaveBeenCalledWith('i1', { default_template: 'classic', default_signer_name: 'ผอ.', default_signer_title: null })
    expect(getInstitution).toHaveBeenCalledTimes(1)
  })

  it('previews a template as a PDF in an iframe and frees the old blob on the next preview', async () => {
    vi.mocked(getInstitution).mockResolvedValue({ ...inst, default_signer_name: 'ผอ.', default_signer_title: 'ผู้อำนวยการ' })
    vi.mocked(previewCertificate).mockResolvedValue({ ok: true, data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:one').mockReturnValueOnce('blob:two')
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'ดูตัวอย่าง แบบมินิมอล' }))
    expect(previewCertificate).toHaveBeenCalledWith({ institution_id: 'i1', template: 'minimal', signer_name: 'ผอ.', signer_title: 'ผู้อำนวยการ' })
    expect(await screen.findByTitle('ตัวอย่างเกียรติบัตร')).toHaveAttribute('src', 'blob:one#toolbar=0&view=FitH')
    expect(screen.getByRole('heading', { name: 'ตัวอย่างแบบมินิมอล' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ดูตัวอย่าง แบบรางวัล' }))
    expect(await screen.findByRole('heading', { name: 'ตัวอย่างแบบรางวัล' })).toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:one')
    await user.click(screen.getByRole('button', { name: 'ปิดตัวอย่าง' }))
    expect(screen.queryByTitle('ตัวอย่างเกียรติบัตร')).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:two')
  })

  it('a failed preview explains itself; the logo hint links to ข้อมูลสถาบัน', async () => {
    vi.mocked(getInstitution).mockResolvedValue(inst)
    vi.mocked(previewCertificate).mockResolvedValue({ ok: false, code: 'internal_error' })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'ดูตัวอย่าง แบบทางการ' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('แสดงตัวอย่างไม่สำเร็จ')
    expect(screen.getByText(/ยังไม่ได้ตั้ง เกียรติบัตรจะไม่มีโลโก้/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'ข้อมูลสถาบัน' }))
    expect(await screen.findByText(/หน้าข้อมูลสถาบัน/)).toBeInTheDocument()
  })

  it('shows an error when the institution cannot be loaded', async () => {
    vi.mocked(getInstitution).mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่สำเร็จ')
  })
  it('D-071: signature upload needs a saved signer; changing the name warns that the signature will be removed', async () => {
    vi.mocked(getInstitution).mockResolvedValue({ ...inst, default_signer_name: 'ดร.สมศักดิ์', default_signature_path: 'i1/s.png' })
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText(/บันทึกแล้ว พิมพ์เหนือเส้นผู้ลงนาม/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ลบลายเซ็น' })).toBeInTheDocument()
    expect(screen.queryByText(/ลายเซ็นผู้ลงนามที่บันทึกไว้จะถูกลบ/)).toBeNull()
    await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), 'x')
    expect(screen.getByText(/ลายเซ็นผู้ลงนามที่บันทึกไว้จะถูกลบ/)).toBeInTheDocument()
  })
  it('D-071: no saved signer = no upload button, just how to get there', async () => {
    vi.mocked(getInstitution).mockResolvedValue({ ...inst })
    renderPage()
    expect(await screen.findByText(/จึงอัปโหลดลายเซ็นผู้ลงนามได้/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เลือกรูปลายเซ็น' })).toBeNull()
  })
  it('the link to the details tab replaces history', async () => {
    vi.mocked(getInstitution).mockResolvedValue(inst)
    renderPage()
    await userEvent.setup().click(await screen.findByRole('link', { name: 'ข้อมูลสถาบัน' }))
    expect(screen.getByText('หน้าข้อมูลสถาบัน REPLACE')).toBeInTheDocument()
  })
})

it('the รางวัล thumbnail draws the gold frame the PDF prints, not the teal seal colour', () => {
  const { container } = render(<TemplateThumb t="award" />)
  expect(container.querySelector('.border-amber')).not.toBeNull()
  expect(container.querySelector('.border-seal')).toBeNull()
})
