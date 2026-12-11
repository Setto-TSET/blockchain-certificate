import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthCard } from './AuthCard'
import { Dialog } from '../../components/ui/Dialog'

function renderCard() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/" element={<p>หน้าแรก</p>} />
        <Route path="/login" element={<AuthCard title="เข้าสู่ระบบ" lead="บรรทัดรอง"><p>ฟอร์ม</p></AuthCard>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthCard (Shoppe layout)', () => {
  it('is one column: title, lead, content, one close button and no picture', () => {
    renderCard()
    expect(screen.getByRole('heading', { level: 1, name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
    expect(screen.getByText('บรรทัดรอง')).toBeInTheDocument()
    expect(screen.getByText('ฟอร์ม')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'ปิด' })).toHaveLength(1)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('the cancel link leaves the popup for the home page', async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
  })

  it('scopes the pill styles to AuthCard, not the shared Dialog', () => {
    const { container } = renderCard()
    expect(container.querySelector('dialog')).toHaveClass('auth-card')
    const other = render(<Dialog open title="t" onClose={() => {}}><p>x</p></Dialog>)
    expect(other.container.querySelector('dialog')).not.toHaveClass('auth-card')
  })

  it('puts the close button after the content in tab order', () => {
    renderCard()
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(names.indexOf('ยกเลิก')).toBeLessThan(names.indexOf('ปิด'))
    expect(names[0]).not.toBe('ปิด')
  })
})
