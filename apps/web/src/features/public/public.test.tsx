import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { getPublicInstitution, listInstitutions, searchPeople, type PublicInstitution, type PublicPerson } from '../../services/public'
import { verifyCertificate } from '../../services/verify'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { HomePage } from './HomePage'
import { SearchPage } from './SearchPage'
import { PublicInstitutionPage } from './PublicInstitutionPage'

vi.mock('../../services/public', async (orig) => ({
  ...(await orig<typeof import('../../services/public')>()),
  listInstitutions: vi.fn(),
  getPublicInstitution: vi.fn(),
  searchPeople: vi.fn(),
}))

vi.mock('../../services/verify', async (orig) => ({
  ...(await orig<typeof import('../../services/verify')>()),
  verifyCertificate: vi.fn(),
}))
vi.mock('../notifications/NotificationBell', () => ({ NotificationBell: () => null }))

const inst = (over: Partial<PublicInstitution> = {}): PublicInstitution =>
  ({ id: 'i1', name: 'วิทยาลัยทดสอบ', address: 'กรุงเทพฯ', contact_email: null, website: null, logo_url: null, approved_at: '2026-10-01T00:00:00Z', ...over })

const person = (over: Partial<PublicPerson> = {}): PublicPerson =>
  ({ slug: 'abc123xyz0', first_name: 'เกียรติ', last_name: 'ดีงาม', education_level: 'higher', university: 'วิทยาลัยทดสอบ', position: null, cert_count: 2, ...over })
const member = (over: Record<string, unknown>) => ({ profile: { id: 'u1', role: 'learner', first_name: 'เกียรติ', last_name: 'ดีงาม', ...over }, memberships: [] }) as unknown as AuthState

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function BackForTest() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => { void navigate(-1) }}>test-back</button>
}

function renderAt(path: string, auth: AuthState | null = null) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}>
        <Link to="/#main">test-skip</Link>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<><SearchPage /><Where /><BackForTest /></>} />
          <Route path="/org/:id" element={<PublicInstitutionPage />} />
        </Routes>
      </MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listInstitutions).mockResolvedValue([inst()])
  vi.mocked(searchPeople).mockResolvedValue([
    person(),
  ])
})

describe('home page (no account)', () => {
  it('has the checking tool, portfolios and institutions, and "ดูทั้งหมด" only when there is more', async () => {
    renderAt('/')
    expect(screen.getByLabelText(/^ไฟล์เกียรติบัตร/)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
    expect(screen.getByText('เกียรติบัตร 2 ใบ')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /^วิทยาลัยทดสอบ/ })).toHaveAttribute('href', '/org/i1')
    expect(screen.queryByRole('link', { name: /ดูทั้งหมด/ })).not.toBeInTheDocument()
  })

  it('shows at most 8 people and 6 institutions and links to the rest', async () => {
    vi.mocked(listInstitutions).mockResolvedValue(Array.from({ length: 7 }, (_, i) => inst({ id: `i${i}`, name: `สถาบัน ${i}` })))
    vi.mocked(searchPeople).mockResolvedValue(Array.from({ length: 9 }, (_, i) => person({ slug: `slug${i}` })))
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'ดูทั้งหมด: แฟ้มสะสมผลงานแนะนำ' })).toHaveAttribute('href', '/search?tab=people')
    expect(await screen.findByRole('link', { name: 'ดูทั้งหมด: สถาบันที่เข้าร่วม' })).toHaveAttribute('href', '/search?tab=institutions')
    expect(document.querySelectorAll('a[href^="/p/"]')).toHaveLength(8)
    expect(document.querySelectorAll('a[href^="/org/"]')).toHaveLength(6)
  })

  it('a confirmed person: the badge says who confirmed them', async () => {
    vi.mocked(searchPeople).mockResolvedValue([person({ verified: true, verified_by_label: 'วิทยาลัยตัวอย่าง' }), person({ slug: 'other', verified: true })])
    renderAt('/')
    const badge = await screen.findByRole('img', { name: 'ผ่านการยืนยันโดย วิทยาลัยตัวอย่าง' })
    expect(badge).toHaveAttribute('title', 'ผ่านการยืนยันโดย วิทยาลัยตัวอย่าง')
    expect(screen.getByRole('img', { name: 'ผ่านการยืนยัน' })).toBeInTheDocument()
  })

  it('a member never sees their own portfolio, and gets the hint when nothing else is public', async () => {
    renderAt('/', member({ share_slug: 'abc123xyz0' }))
    expect(await screen.findByText(/ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน/)).toBeInTheDocument()
    expect(document.querySelector('a[href="/p/abc123xyz0"]')).toBeNull()
  })

  it('the logo starts over; the skip link keeps the answer', async () => {
    vi.mocked(verifyCertificate).mockResolvedValue({ ok: true, data: { status: 'unverified', chain: null, certificate: null } })
    const user = userEvent.setup()
    renderAt('/')
    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), '3f0c2b1a-1111-4222-8333-444455556666')
    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
    const again = { name: 'ตรวจสอบใบอื่น' }
    expect(await screen.findByRole('button', again)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'test-skip' }))
    expect(screen.getByRole('button', again)).toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: 'CertChain' })[0]!)
    expect(screen.getByLabelText(/^ไฟล์เกียรติบัตร/)).toBeInTheDocument()
    expect(screen.queryByRole('button', again)).not.toBeInTheDocument()
  })

  it('a failed list leaves the checking tool usable', async () => {
    vi.mocked(listInstitutions).mockRejectedValue(new Error('boom'))
    renderAt('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('โหลดข้อมูลไม่สำเร็จ')
    expect(screen.getByLabelText(/^ไฟล์เกียรติบัตร/)).toBeEnabled()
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
    expect(screen.queryByRole('heading', { name: 'แฟ้มสะสมผลงานแนะนำ' })).not.toBeInTheDocument()
  })
})

describe('institution page', () => {
  it('links only http(s) websites', async () => {
    vi.mocked(getPublicInstitution).mockResolvedValue(inst({ website: 'javascript:alert(1)' }))
    renderAt('/org/i1')
    expect(await screen.findByRole('heading', { name: 'วิทยาลัยทดสอบ' })).toBeInTheDocument()
    expect(screen.queryByText('javascript:alert(1)')).not.toBeInTheDocument()
  })

  it('says once that it is an institution, without a tag on the logo box', async () => {
    vi.mocked(getPublicInstitution).mockResolvedValue(inst({ logo_url: null }))
    renderAt('/org/i1')
    expect(await screen.findByRole('heading', { name: 'วิทยาลัยทดสอบ' })).toBeInTheDocument()
    expect(screen.queryByText('สถาบัน')).not.toBeInTheDocument()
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
    const people = await screen.findByRole('tab', { name: 'บุคคล 1' })
    expect(people).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'สถาบัน 1' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tabpanel', { name: 'บุคคล 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
  })

  it('switching tab keeps the query in the URL and shows institution tiles', async () => {
    renderAt('/search?q=ดีงาม')
    await userEvent.click(await screen.findByRole('tab', { name: 'สถาบัน 1' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab=institutions')
    expect(screen.getByTestId('where')).toHaveTextContent('q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
    expect(screen.getByRole('link', { name: /วิทยาลัยทดสอบ/ })).toHaveAttribute('href', '/org/i1')
    expect(screen.queryByRole('link', { name: /เกียรติ ดีงาม/ })).toBeNull()
  })

  it('Back returns to the previous tab', async () => {
    renderAt('/search?q=ดีงาม')
    await userEvent.click(await screen.findByRole('tab', { name: 'สถาบัน 1' }))
    await userEvent.click(screen.getByRole('tab', { name: 'สถาบัน 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'test-back' }))
    expect(await screen.findByRole('tab', { name: 'บุคคล 1' })).toHaveAttribute('aria-selected', 'true')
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
    expect(await screen.findByRole('tab', { name: 'สถาบัน 1' })).toHaveAttribute('aria-selected', 'true')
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
