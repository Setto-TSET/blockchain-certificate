import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { loadPublicPortfolio, type PublicPortfolio } from '../../services/publicPortfolio'
import { PublicPortfolioPage } from './PublicPortfolioPage'

vi.mock('../../services/publicPortfolio', () => ({ loadPublicPortfolio: vi.fn() }))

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
    const about = within(screen.getByRole('list', { name: 'ข้อมูลโดยย่อ' }))
    expect(about.getByText('ผู้ใช้ทั่วไป/นักเรียน')).toBeInTheDocument()
    expect(about.getByText('วิทยาลัยตัวอย่าง')).toBeInTheDocument()
    expect(about.getByText('อุดมศึกษา')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'รายการเกียรติบัตร' })).not.toBeInTheDocument()
    // D-068: certificates, works and about sit in side tabs; certificates open first.
    expect(within(screen.getByRole('tabpanel', { name: /เกียรติบัตร/ })).getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c1')
    await userEvent.setup().click(screen.getByRole('tab', { name: /ผลงาน/ }))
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
    expect(await screen.findByText('ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้')).toBeInTheDocument()
    expect(screen.getByText('ยังไม่มีผลงานที่แสดงในแฟ้มนี้')).toBeInTheDocument()
  })

  it('three or more certificates scroll in a carousel', async () => {
    const certs = ['c1', 'c2', 'c3'].map((id) => ({ ...sample.certificates[0]!, id, activity_name: `กิจกรรม ${id}` }))
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, certificates: certs } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    const carousel = await screen.findByRole('region', { name: 'รายการเกียรติบัตร' })
    expect(within(carousel).getAllByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveLength(3)
  })

  it('shows at most six skills and counts the rest', async () => {
    const skills = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, profile: { ...sample.profile, skills } } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    const list = within(await screen.findByRole('list', { name: 'ทักษะ' }))
    expect(list.getAllByRole('listitem')).toHaveLength(7)
    expect(list.getByText('+2')).toBeInTheDocument()
    expect(list.queryByText('G')).not.toBeInTheDocument()
  })

  it('shows the avatar photo instead of the first letter when there is one', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, profile: { ...sample.profile, avatar_url: 'https://storage.example/a.jpg' } } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    await screen.findByRole('heading', { level: 1, name: 'ธนกร ใจดี' })
    expect(document.querySelector('header img')).toHaveAttribute('src', 'https://storage.example/a.jpg')
    expect(screen.queryByText('ธ')).not.toBeInTheDocument()
  })

  it('without a photo the round avatar shows the first letter', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: sample })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    await screen.findByRole('heading', { level: 1, name: 'ธนกร ใจดี' })
    expect(screen.getByText('ธ')).toBeInTheDocument()
  })
})
