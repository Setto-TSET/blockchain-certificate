import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CustomTemplateField } from './CustomTemplateField'
import { checkBackground, placeAt } from './customLayout'

const layout = { background_url: 'https://x/bg.png', name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }

describe('placeAt', () => {
  it('turns a click into page fractions, clamped to the safe area', () => {
    const rect = { left: 100, top: 50, width: 842, height: 595 }
    expect(placeAt(100 + 421, 50 + 297.5, rect)).toEqual({ name_x: 0.5, name_y: 0.5 })
    expect(placeAt(0, 0, rect)).toEqual({ name_x: 0.05, name_y: 0.05 })
    expect(placeAt(5000, 5000, rect)).toEqual({ name_x: 0.95, name_y: 0.95 })
  })
})

describe('checkBackground', () => {
  it('PNG/JPEG up to 1 MB only', () => {
    expect(checkBackground({ type: 'image/png', size: 1024 * 1024 })).toBeNull()
    expect(checkBackground({ type: 'image/jpeg', size: 1024 * 1024 + 1 })).toMatch(/1 MB/)
    expect(checkBackground({ type: 'application/pdf', size: 10 })).toMatch(/PNG/)
  })
})

describe('CustomTemplateField', () => {
  const noUpload = vi.fn(async () => ({ ok: true as const, data: { url: 'u' } }))
  it('arrow keys move the name by 1% (keyboard alternative to clicking)', () => {
    const onChange = vi.fn()
    render(<CustomTemplateField value={layout} onChange={onChange} sampleName="สมหญิง ใจดี" upload={noUpload} />)
    fireEvent.keyDown(screen.getByRole('group', { name: 'ตำแหน่งชื่อผู้รับ' }), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith({ ...layout, name_x: 0.51 })
  })
  it('a click places the name where it lands', () => {
    const onChange = vi.fn()
    render(<CustomTemplateField value={layout} onChange={onChange} sampleName="x" upload={noUpload} />)
    const box = screen.getByRole('group', { name: 'ตำแหน่งชื่อผู้รับ' })
    box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 842, height: 595, right: 842, bottom: 595, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.click(box, { clientX: 210.5, clientY: 446.25 })
    expect(onChange).toHaveBeenCalledWith({ ...layout, name_x: 0.25, name_y: 0.75 })
  })
  it('rejects a file over 1 MB without uploading', async () => {
    const upload = vi.fn()
    render(<CustomTemplateField value={null} onChange={vi.fn()} sampleName="x" upload={upload} />)
    const big = new File([new Uint8Array(1024 * 1024 + 1)], 'bg.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('อัปโหลดแบบเกียรติบัตร'), { target: { files: [big] } })
    expect(await screen.findByText(/ไม่เกิน 1 MB บันทึก/)).toBeTruthy()
    expect(upload).not.toHaveBeenCalled()
  })
  it('after upload, starts from the default layout with the new URL', async () => {
    const onChange = vi.fn()
    const upload = vi.fn(async () => ({ ok: true as const, data: { url: 'https://x/new.png' } }))
    render(<CustomTemplateField value={null} onChange={onChange} sampleName="x" upload={upload} />)
    fireEvent.change(screen.getByLabelText('อัปโหลดแบบเกียรติบัตร'), { target: { files: [new File(['x'], 'bg.png', { type: 'image/png' })] } })
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ ...layout, background_url: 'https://x/new.png' }))
  })
})
