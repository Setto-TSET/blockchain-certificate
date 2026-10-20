import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { getPublicInstitution, getPublicPortfolio, listInstitutions, searchPeople, type PublicInstitution } from '../../services/public'
import { HomePage } from './HomePage'
import { SearchPage } from './SearchPage'
import { PublicPortfolioPage } from './PublicPortfolioPage'
import { PublicInstitutionPage } from './PublicInstitutionPage'

vi.mock('../../services/public', async (orig) => ({
  ...(await orig<typeof import('../../services/public')>()),
  listInstitutions: vi.fn(),
  getPublicInstitution: vi.fn(),
  searchPeople: vi.fn(),
  getPublicPortfolio: vi.fn(),
}))

const inst = (over: Partial<PublicInstitution> = {}): PublicInstitution =>
  ({ id: 'i1', name: 'วิทยาลัยทดสอบ', address: 'กรุงเทพฯ', contact_email: null, website: null, logo_url: null, approved_at: '2026-10-01T00:00:00Z', ...over })

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<><SearchPage /><Where /></>} />
          <Route path="/p/:slug" element={<PublicPortfolioPage />} />
          <Route path="/org/:id" element={<PublicInstitutionPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listInstitutions).mockResolvedValue([inst()])
  vi.mocked(searchPeople).mockResolvedValue([
    { slug: 'abc123xyz0', first_name: 'เกียรติ', last_name: 'ดีงาม', education_level: 'higher', university: 'วิทยาลัยทดสอบ', position: null, cert_count: 2 },
  ])
})

describe('home page (no account)', () => {
  it('lists member institutions and public portfolios with links', async () => {
    renderAt('/')
    expect(await screen.findByRole('link', { name: /กรุงเทพฯ/ })).toHaveAttribute('href', '/org/i1')
    expect(await screen.findByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
    expect(screen.getByText('ใบรับรอง 2 ใบ')).toBeInTheDocument()
  })

  it('search goes to /search with the query', async () => {
    renderAt('/')
    await userEvent.type(screen.getByLabelText('ค้นหาแฟ้มสะสมผลงานหรือสถาบัน'), 'ดีงาม{Enter}')
    expect(await screen.findByTestId('where')).toHaveTextContent('/search?q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
    expect(searchPeople).toHaveBeenLastCalledWith('ดีงาม')
    expect(listInstitutions).toHaveBeenLastCalledWith('ดีงาม')
  })

  it('shows an empty state when nothing is public yet', async () => {
    vi.mocked(listInstitutions).mockResolvedValue([])
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/')
    expect(await screen.findByText('ยังไม่มีสถาบันที่เข้าร่วม')).toBeInTheDocument()
  })
})

describe('shared portfolio', () => {
  it('shows certificates with a verify link and works without files', async () => {
    vi.mocked(getPublicPortfolio).mockResolvedValue({
      first_name: 'เกียรติ', last_name: 'ดีงาม', bio: null, skills: ['ภาษาอังกฤษ'], university: null, education_level: 'secondary', position: null,
      certificates: [{ id: 'c1', activity_name: 'ค่ายวิทยาศาสตร์', issued_at: '2026-10-01T00:00:00Z', institution_id: 'i1', institution_name: 'วิทยาลัยทดสอบ' }],
      works: [{ title: 'โครงงาน', mime_type: 'application/pdf', created_at: '2026-10-02T00:00:00Z' }],
    })
    renderAt('/p/abc123xyz0')
    expect(await screen.findByRole('heading', { name: 'เกียรติ ดีงาม' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ตรวจสอบใบรับรอง' })).toHaveAttribute('href', '/verify/c1')
    expect(screen.getByText('โครงงาน')).toBeInTheDocument()
  })

  it('private or unknown slug shows not found', async () => {
    vi.mocked(getPublicPortfolio).mockResolvedValue(null)
    renderAt('/p/nosuchslug')
    expect(await screen.findByText('ไม่พบหน้าที่ต้องการ')).toBeInTheDocument()
  })
})

describe('institution page', () => {
  it('links only http(s) websites', async () => {
    vi.mocked(getPublicInstitution).mockResolvedValue(inst({ website: 'javascript:alert(1)' }))
    renderAt('/org/i1')
    expect(await screen.findByRole('heading', { name: 'วิทยาลัยทดสอบ' })).toBeInTheDocument()
    expect(screen.queryByText('javascript:alert(1)')).not.toBeInTheDocument()
  })
})
