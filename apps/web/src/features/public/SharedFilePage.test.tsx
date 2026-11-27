import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { openSharedFile } from '../../services/shares'
import { SharedFilePage } from './SharedFilePage'

vi.mock('../../services/shares', () => ({ openSharedFile: vi.fn() }))

function renderAt(token: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/s/${token}`]}>
        <Routes><Route path="/s/:token" element={<SharedFilePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SharedFilePage', () => {
  it('shows a shared image with open and download actions', async () => {
    vi.mocked(openSharedFile).mockResolvedValue({ ok: true, data: { title: 'โปสเตอร์โครงงาน', mime_type: 'image/png', size_bytes: 2048, created_at: '2026-11-01T00:00:00Z', owner_name: 'ธนกร', url: 'https://signed/x.png', expires_at: null } })
    renderAt('A'.repeat(22))
    expect(await screen.findByRole('heading', { name: 'โปสเตอร์โครงงาน' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'โปสเตอร์โครงงาน' })).toHaveAttribute('src', 'https://signed/x.png')
    expect(screen.getByRole('link', { name: 'ดาวน์โหลด' })).toBeInTheDocument()
  })

  it('explains an expired or revoked link plainly', async () => {
    vi.mocked(openSharedFile).mockResolvedValue({ ok: false, code: 'share_unavailable' })
    renderAt('B'.repeat(22))
    expect(await screen.findByText('ลิงก์นี้ใช้ไม่ได้แล้ว')).toBeInTheDocument()
  })
})
