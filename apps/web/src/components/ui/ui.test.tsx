import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Button } from './Button'
import { FormError } from './FormError'
import { TextField } from './TextField'
import { DataTable } from './DataTable'
import { EmptyState } from './EmptyState'
import { HashText, shortHash } from './HashText'

describe('ui primitives', () => {
  it('Button shows busy state and is disabled while loading', () => {
    render(<Button loading>บันทึก</Button>)
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
  it('Button ripples from the press point and cleans up', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const own = vi.fn()
    render(<Button onPointerDown={own}>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'บันทึก' })
    fireEvent.pointerDown(b, { button: 0, clientX: 10, clientY: 10 })
    const r = b.querySelector('.ripple')
    expect(r).not.toBeNull()
    expect(r).toHaveAttribute('aria-hidden', 'true')
    expect(own).toHaveBeenCalledTimes(1)
    fireEvent.animationEnd(r!)
    expect(b.querySelector('.ripple')).toBeNull()
    Reflect.deleteProperty(window, 'matchMedia')
  })

  it('Button has no ripple while loading', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    render(<Button loading>บันทึก</Button>)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { button: 0, clientX: 10, clientY: 10 })
    expect(b.querySelector('.ripple')).toBeNull()
    Reflect.deleteProperty(window, 'matchMedia')
  })
  it('Button has no ripple under reduced motion', () => {
    render(<Button>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'บันทึก' })
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10 })
    expect(b.querySelector('.ripple')).toBeNull()
  })
  it('FormError renders nothing without a code', () => {
    const { container } = render(<FormError code={null} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('FormError renders the catalogue message as an alert', () => {
    render(<FormError code="invalid_credentials" />)
    expect(screen.getByRole('alert')).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  })
  it('TextField links label and error to the input', () => {
    render(<TextField label="อีเมล" errorCode="invalid_email" />)
    const input = screen.getByLabelText('อีเมล')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('รูปแบบอีเมลไม่ถูกต้อง')
  })
  it('DataTable renders a captioned table with one cell per column', () => {
    render(<DataTable caption="สมาชิก" rows={[{ id: 'a', name: 'ก' }, { id: 'b', name: 'ข' }]} rowKey={(r) => r.id}
      columns={[{ head: 'ชื่อ', cell: (r) => r.name }, { head: 'รหัส', cell: (r) => r.id }]} />)
    expect(screen.getByRole('table', { name: 'สมาชิก' })).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByRole('cell', { name: 'ข' })).toBeInTheDocument()
  })
  it('EmptyState shows the title, the hint and its one action', () => {
    render(<EmptyState title="ยังไม่มีเอกสาร" action={<Button>อัปโหลด</Button>}>อัปโหลดไฟล์แรกได้เลย</EmptyState>)
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีเอกสาร')
    expect(screen.getByText('อัปโหลดไฟล์แรกได้เลย')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'อัปโหลด' })).toBeInTheDocument()
  })
  it('shortHash keeps the start and end of long ids and leaves short ones alone', () => {
    expect(shortHash('0x1234567890abcdef1234567890abcdef')).toBe('0x12345678…abcdef')
    expect(shortHash('abc123')).toBe('abc123')
  })
  it('HashText keeps the full value in the tooltip and names the copy button', () => {
    const v = '0x1234567890abcdef1234567890abcdef'
    render(<HashText value={v} label="รหัสตรวจสอบ" />)
    expect(screen.getByTitle(v)).toHaveTextContent('0x12345678…abcdef')
    expect(screen.getByRole('button', { name: 'คัดลอกรหัสตรวจสอบ' })).toBeInTheDocument()
  })
})
