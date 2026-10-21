import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { loadPublicPortfolio, type PublicPortfolio } from '../../services/publicPortfolio'
import { searchPublic } from '../../services/search'
import { PublicPortfolioPage } from './PublicPortfolioPage'
import { SearchBox } from './SearchBox'

vi.mock('../../services/publicPortfolio', () => ({ loadPublicPortfolio: vi.fn() }))
vi.mock('../../services/search', async (orig) => ({ ...(await orig<typeof import('../../services/search')>()), searchPublic: vi.fn() }))

const sample: PublicPortfolio = {
  profile: { first_name: 'ธนกร', last_name: 'ใจดี', role: 'learner', bio: 'ชอบเขียนโปรแกรม', skills: ['Python'], university: 'วิทยาลัยตัวอย่าง', education_level: 'higher', position: null },
  certificates: [{ id: 'c1', activity_name: 'ค่ายพัฒนาทักษะ', institution_name: 'วิทยาลัยตัวอย่าง', issued_at: '2026-10-01T00:00:00Z', expires_at: null }],
  items: [{ id: 'i1', title: 'รายงานโครงงาน', mime_type: 'application/pdf', size_bytes: 2048, created_at: '2026-10-02T00:00:00Z', url: 'https://storage.example/signed/x' }],
}

function wrap(el: ReactNode, path = '/') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/p/:slug" element={el} />
          <Route path="/" element={el} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('/p/:slug', () => {
  it('shows the profile, certificates linked to /verify, and shared items', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: sample })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    expect(await screen.findByRole('heading', { level: 1, name: 'ธนกร ใจดี' })).toBeInTheDocument()
    expect(loadPublicPortfolio).toHaveBeenCalledWith('abc123xyz0')
    expect(screen.getByText('นักเรียน/นักศึกษา · วิทยาลัยตัวอย่าง · อุดมศึกษา')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'ใบรับรอง' })).getByRole('link', { name: 'ตรวจสอบใบรับรอง' })).toHaveAttribute('href', '/verify/c1')
    expect(screen.getByRole('link', { name: 'เปิดผลงาน' })).toHaveAttribute('href', 'https://storage.example/signed/x')
    expect(screen.getByText('Python')).toBeInTheDocument()
  })

  it('unknown or private slug shows the not-found message', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: false, code: 'not_found' })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่พบแฟ้มสะสมผลงานนี้')
  })

  it('empty sections say so', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, certificates: [], items: [] } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    expect(await screen.findByText('ยังไม่มีใบรับรองที่แสดงในแฟ้มนี้')).toBeInTheDocument()
    expect(screen.getByText('ยังไม่มีผลงานที่แสดงในแฟ้มนี้')).toBeInTheDocument()
  })
})

describe('home search', () => {
  it('waits for 2 characters, then lists people (linked) and institutions', async () => {
    vi.mocked(searchPublic).mockResolvedValue([
      { kind: 'person', title: 'ธนกร ใจดี', subtitle: 'วิทยาลัยตัวอย่าง', slug: 'abc123xyz0' },
      { kind: 'institution', title: 'วิทยาลัยตัวอย่าง', institution_id: 'i1' },
    ])
    const user = userEvent.setup()
    wrap(<SearchBox />)
    await user.type(screen.getByLabelText('คำค้นหา'), 'ธ')
    await new Promise((r) => setTimeout(r, 400))
    expect(searchPublic).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('คำค้นหา'), 'น')
    expect(await screen.findByRole('link', { name: /ธนกร ใจดี/ })).toHaveAttribute('href', '/p/abc123xyz0')
    expect(screen.getByText('สถาบันที่อนุมัติแล้ว')).toBeInTheDocument()
    await waitFor(() => expect(searchPublic).toHaveBeenLastCalledWith('ธน'))
  })

  it('says when nothing matches', async () => {
    vi.mocked(searchPublic).mockResolvedValue([])
    const user = userEvent.setup()
    wrap(<SearchBox />)
    await user.type(screen.getByLabelText('คำค้นหา'), 'ไม่มีชื่อนี้')
    expect(await screen.findByText(/ไม่พบผลลัพธ์ที่ตรงกับ/)).toBeInTheDocument()
  })
})
