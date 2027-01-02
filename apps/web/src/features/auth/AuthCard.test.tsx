import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { AuthCard } from './AuthCard'

function Home() {
  const navigate = useNavigate()
  return <><p>หน้าแรก</p><button type="button" onClick={() => navigate(-1)}>back</button></>
}

function renderCard() {
  render(
    <MemoryRouter initialEntries={['/before', '/login']} initialIndex={1}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/before" element={<p>หน้าก่อน</p>} />
        <Route path="/login" element={<AuthCard title="เข้าสู่ระบบ" lead="บรรทัดรอง"><p>ฟอร์ม</p></AuthCard>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthCard', () => {
  it('is a page of its own, not a dialog, and ยกเลิก leads home', async () => {
    renderCard()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
    expect(screen.getByText('บรรทัดรอง')).toBeInTheDocument()
    expect(screen.getByText('ฟอร์ม')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('link', { name: 'ยกเลิก' }))
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
    // ยกเลิก replaces the entry: Back goes to the page before the form, not to the form again.
    await userEvent.setup().click(screen.getByRole('button', { name: 'back' }))
    expect(await screen.findByText('หน้าก่อน')).toBeInTheDocument()
  })
})
