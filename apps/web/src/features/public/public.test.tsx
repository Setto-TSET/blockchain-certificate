import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { getPublicInstitution, listInstitutions, searchPeople, type PublicInstitution } from '../../services/public'
import { HomePage } from './HomePage'
import { SearchPage } from './SearchPage'
import { PublicInstitutionPage } from './PublicInstitutionPage'

vi.mock('../../services/public', async (orig) => ({
  ...(await orig<typeof import('../../services/public')>()),
  listInstitutions: vi.fn(),
  getPublicInstitution: vi.fn(),
  searchPeople: vi.fn(),
}))

const inst = (over: Partial<PublicInstitution> = {}): PublicInstitution =>
  ({ id: 'i1', name: 'วิทยาลัยทดสอบ', address: 'กรุงเทพฯ', contact_email: null, website: null, logo_url: null, approved_at: '2026-10-01T00:00:00Z', ...over })

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function BackForTest() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => { void navigate(-1) }}>test-back</button>
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<><SearchPage /><Where /><BackForTest /></>} />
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
  it('shows portfolios in a carousel and institutions as round links', async () => {
    renderAt('/')
    expect(await screen.findByRole('region', { name: 'แฟ้มสะสมผลงานแนะนำ' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
    expect(screen.getByText('เกียรติบัตรที่ตรวจสอบได้ 2 ใบ')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'วิทยาลัยทดสอบ' })).toHaveAttribute('href', '/org/i1')
    expect(screen.getByRole('list', { name: 'สถาบันที่เข้าร่วม' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ดูทั้งหมด' })).toHaveAttribute('href', '/search?tab=institutions')
  })

  it('search goes to /search with the query', async () => {
    renderAt('/')
    await userEvent.type(screen.getByLabelText('ค้นหาแฟ้มสะสมผลงานหรือสถาบัน'), 'ดีงาม{Enter}')
    expect(await screen.findByTestId('where')).toHaveTextContent('/search?q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
    expect(searchPeople).toHaveBeenLastCalledWith('ดีงาม')
    expect(listInstitutions).toHaveBeenLastCalledWith('ดีงาม')
  })

  it('a new search keeps the chosen tab', async () => {
    renderAt('/search?q=ก&tab=institutions')
    const box = screen.getByLabelText('ค้นหาแฟ้มสะสมผลงานหรือสถาบัน')
    await userEvent.clear(box)
    await userEvent.type(box, 'ดีงาม{Enter}')
    expect(await screen.findByTestId('where')).toHaveTextContent('/search?q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1&tab=institutions')
  })

  it('shows an empty state when nothing is public yet', async () => {
    vi.mocked(listInstitutions).mockResolvedValue([])
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/')
    expect(await screen.findByText('ยังไม่มีสถาบันที่เข้าร่วม')).toBeInTheDocument()
  })
})

describe('institution page', () => {
  it('links only http(s) websites', async () => {
    vi.mocked(getPublicInstitution).mockResolvedValue(inst({ website: 'javascript:alert(1)' }))
    renderAt('/org/i1')
    expect(await screen.findByRole('heading', { name: 'วิทยาลัยทดสอบ' })).toBeInTheDocument()
    expect(screen.queryByText('javascript:alert(1)')).not.toBeInTheDocument()
  })

  it('unknown or unapproved institution says so and links to the list', async () => {
    vi.mocked(getPublicInstitution).mockResolvedValue(null)
    renderAt('/org/nope')
    expect(await screen.findByText('ไม่พบสถาบันนี้')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ดูรายชื่อสถาบันที่เข้าร่วม' })).toHaveAttribute('href', '/search')
  })
})

describe('search page', () => {
  it('opens on the people tab with counts for a query', async () => {
    renderAt('/search?q=ดีงาม')
    const people = await screen.findByRole('tab', { name: 'บุคคล (1)' })
    expect(people).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'สถาบัน (1)' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tabpanel', { name: 'บุคคล (1)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
  })

  it('switching tab keeps the query in the URL and shows institution tiles', async () => {
    renderAt('/search?q=ดีงาม')
    await userEvent.click(await screen.findByRole('tab', { name: 'สถาบัน (1)' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab=institutions')
    expect(screen.getByTestId('where')).toHaveTextContent('q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
    expect(screen.getByRole('link', { name: /วิทยาลัยทดสอบ/ })).toHaveAttribute('href', '/org/i1')
    expect(screen.queryByRole('link', { name: /เกียรติ ดีงาม/ })).toBeNull()
  })

  it('Back returns to the previous tab', async () => {
    renderAt('/search?q=ดีงาม')
    await userEvent.click(await screen.findByRole('tab', { name: 'สถาบัน (1)' }))
    await userEvent.click(screen.getByRole('tab', { name: 'สถาบัน (1)' }))
    await userEvent.click(screen.getByRole('button', { name: 'test-back' }))
    expect(await screen.findByRole('tab', { name: 'บุคคล (1)' })).toHaveAttribute('aria-selected', 'true')
  })

  it('a failed people query stays visible on the default tab', async () => {
    vi.mocked(searchPeople).mockRejectedValue(new Error('boom'))
    renderAt('/search')
    expect(await screen.findByRole('alert')).toHaveTextContent('โหลดข้อมูลไม่สำเร็จ')
    expect(screen.getByRole('tab', { name: 'บุคคล' })).toHaveAttribute('aria-selected', 'true')
  })

  it('?tab=institutions deep-links to that tab', async () => {
    renderAt('/search?tab=institutions')
    expect(await screen.findByRole('tab', { name: 'สถาบัน' })).toHaveAttribute('aria-selected', 'true')
  })

  it('falls back to institutions when only institutions match', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?q=วิทยาลัย')
    expect(await screen.findByRole('tab', { name: 'สถาบัน (1)' })).toHaveAttribute('aria-selected', 'true')
  })

  it('without a query: no counts, and the people tab invites a search', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?tab=people')
    expect(await screen.findByRole('tab', { name: 'บุคคล' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('พิมพ์ชื่อหรือนามสกุลในช่องค้นหาด้านบนเพื่อหาแฟ้มสะสมผลงาน')).toBeInTheDocument()
  })

  it('a query with no people shows the people hint on that tab', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?q=zzz&tab=people')
    expect(await screen.findByText('ไม่พบแฟ้มสะสมผลงาน “zzz” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว')).toBeInTheDocument()
  })
})
