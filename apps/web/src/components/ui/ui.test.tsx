import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'
import { FormError } from './FormError'
import { TextField } from './TextField'

describe('ui primitives', () => {
  it('Button shows busy state and is disabled while loading', () => {
    render(<Button loading>บันทึก</Button>)
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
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
})
