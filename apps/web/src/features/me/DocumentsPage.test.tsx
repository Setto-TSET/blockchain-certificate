import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import type { Result } from '../../features/auth/session'
import { deletePortfolioItem, listPortfolio, listReceived, setItemPublic, uploadPortfolioFile, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { msgOf } from '../../lib/messages'
import { dismissToast, subscribeToasts } from '../../lib/notify'
import { addShareSlug, updateProfile } from '../../services/profile'
import { createBundleShare, listCertShareLinks, listShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { DocumentsPage } from './DocumentsPage'
import { saveDoc } from './docs'

vi.mock('../../services/portfolio', async (orig) => ({
  ...(await orig<typeof import('../../services/portfolio')>()),
  deletePortfolioItem: vi.fn(), listPortfolio: vi.fn(), listReceived: vi.fn(), setItemPublic: vi.fn(), signedUrl: vi.fn(), uploadPortfolioFile: vi.fn(),
}))
vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn(), addShareSlug: vi.fn() }))
vi.mock('../../services/shares', () => ({
  createBundleShare: vi.fn(), createShareLink: vi.fn(), listCertShareLinks: vi.fn(async () => []), listShareLinks: vi.fn(async () => []), revokeShareLink: vi.fn(),
}))
vi.mock('./docs', async (orig) => ({ ...(await orig<typeof import('./docs')>()), saveDoc: vi.fn() }))

const cert = (id: string, activity_name: string, over: Partial<ReceivedCert> = {}) =>
  ({ id, activity_name, status: 'verified', issued_at: '2026-10-01T00:00:00Z', institution_name: 'วิทยาลัยตัวอย่าง', ...over }) as ReceivedCert
const item = (id: string, title: string, over: Partial<PortfolioItem> = {}) =>
  ({ id, title, file_url: `u1/${id}.pdf`, mime_type: 'application/pdf', size_bytes: 2048, is_public: true, created_at: '2026-10-02T00:00:00Z', ...over }) as PortfolioItem

const onChain = { id: 'c9', status: 'verified', ipfs_cid: 'bafy', doc_hash: '0xhash', cert_uid: '0xuid', tx_hash_issue: '0xtx' } as NonNullable<PortfolioItem['certificate']>

let router: ReturnType<typeof createMemoryRouter>
function show(at: string | string[] = '/me/documents', over: Partial<Profile> = {}) {
  const profile = { id: 'u1', role: 'learner', email: 'a@b.c', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'link_only', share_slug: 'abc123xyz0', ...over } as Profile
  router = createMemoryRouter([{ path: '/me/documents', element: <DocumentsPage /> }, { path: '*', element: <p>หน้าอื่น</p> }], { initialEntries: [at].flat() })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={{ session: { user: { id: 'u1' } } as Session, profile, memberships: [], otpVerified: true, loading: false } as AuthState}><RouterProvider router={router} /></AuthContext.Provider>
      <Toaster />
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false }) // dropping a file bypasses the accept filter
}
const card = (name: RegExp) => screen.findByRole('button', { name })
/** Whether closing the tab is held. The page's guard comes and goes in the same step, a moment after what the screen shows. */
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
const cards = () => within(screen.getByRole('list', { name: 'เอกสารในแฟ้ม' })).getAllByRole('listitem').length - 1 // without the add card
const heading = () => screen.getByRole('heading', { level: 1 })
const pdf = (name: string) => new File(['%PDF-1'], name, { type: 'application/pdf' })

beforeEach(() => {
  vi.clearAllMocks()
  subscribeToasts((all) => all.forEach((t) => dismissToast(t.id)))() // the store outlives a test
  vi.mocked(listReceived).mockResolvedValue([cert('c1', 'ค่ายวิทย์'), cert('c2', 'ค่ายกีฬา', { status: 'pending', issued_at: null })])
  vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน')])
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})

describe('folder', () => {
  it('counts each status and filters by it; few documents need no search', async () => {
    const user = show()
    await card(/ค่ายวิทย์/)
    expect(screen.queryByLabelText('ค้นหาในแฟ้ม')).toBeNull()
    expect(screen.getByRole('button', { name: 'ทั้งหมด 3' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'รอตรวจสอบยืนยัน 2' }))
    expect(cards()).toBe(2)
    await user.click(screen.getByRole('button', { name: 'ไม่ผ่าน / ถูกเพิกถอน 0' }))
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(cards()).toBe(3)
    expect(heading()).toHaveFocus()
  })

  it('more than eight documents can be searched and sorted', async () => {
    vi.mocked(listReceived).mockResolvedValue(Array.from({ length: 9 }, (_, i) => cert(`n${i}`, `กิจกรรม ${i}`)))
    const user = show()
    await user.type(await screen.findByLabelText('ค้นหาในแฟ้ม'), 'กิจกรรม 4')
    expect(cards()).toBe(1)
    expect(screen.getByLabelText('เรียงตาม')).toBeInTheDocument()
  })

  // Ten documents: enough for the search and the order.
  const many = () => vi.mocked(listReceived).mockResolvedValue(Array.from({ length: 9 }, (_, i) => cert(`n${i}`, `กิจกรรม ${i}`, { issued_at: `2026-10-0${i + 1}T00:00:00Z` })))
  const chosen = () => ({
    status: screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent), q: screen.getByLabelText<HTMLInputElement>('ค้นหาในแฟ้ม').value,
    sort: screen.getByLabelText<HTMLSelectElement>('เรียงตาม').value, first: screen.getAllByRole('button', { name: /^กิจกรรม/ })[0]!.textContent, cards: cards(),
  })
  const FILTERED = { status: ['ผ่านการยืนยัน 9'], q: 'กิจกรรม', sort: 'oldest', first: expect.stringContaining('กิจกรรม 0'), cards: 9 }

  it('filter, search and order are in the address, so a reload keeps them', async () => {
    many()
    const user = show()
    await user.type(await screen.findByLabelText('ค้นหาในแฟ้ม'), 'กิจกรรม')
    await user.click(screen.getByRole('button', { name: 'ผ่านการยืนยัน 9' }))
    await user.selectOptions(screen.getByLabelText('เรียงตาม'), 'oldest')
    expect(chosen()).toEqual(FILTERED)
    const { pathname, search } = router.state.location
    cleanup()
    show(pathname + search)
    await screen.findByLabelText('ค้นหาในแฟ้ม')
    expect(chosen()).toEqual(FILTERED)
  })

  it('Back from the check page keeps them, with the document open and after closing it', async () => {
    many()
    const user = show(['/elsewhere', '/me/documents'])
    await user.type(await screen.findByLabelText('ค้นหาในแฟ้ม'), 'กิจกรรม')
    await user.click(screen.getByRole('button', { name: 'ผ่านการยืนยัน 9' }))
    await user.selectOptions(screen.getByLabelText('เรียงตาม'), 'oldest')
    await user.click(await card(/กิจกรรม 3/))
    await user.click(within(screen.getByRole('dialog', { name: 'กิจกรรม 3' })).getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }))
    expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
    await act(() => router.navigate(-1))
    await user.click(within(await screen.findByRole('dialog', { name: 'กิจกรรม 3' })).getByRole('button', { name: 'ปิด' }))
    expect(chosen()).toEqual(FILTERED)
    await act(() => router.navigate(-1)) // choosing them made no history of its own
    expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
  })

  it.each([
    { panel: 'opened here', at: '/me/documents?status=ok&q=กิจกรรม&sort=oldest' },
    { panel: 'that came with the address', at: '/me/documents?status=ok&q=กิจกรรม&sort=oldest&add=1' },
  ])('after an upload in a panel $panel the new file is in the list, and one Back leaves the page', async ({ at }) => {
    many()
    vi.mocked(uploadPortfolioFile).mockImplementation(async () => {
      vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน'), item('n1', 'ไฟล์ใหม่')])
      return { ok: true, data: { id: 'n1', path: 'x' } }
    })
    const user = show(['/elsewhere', at])
    await screen.findByLabelText('ค้นหาในแฟ้ม')
    expect(screen.queryByRole('button', { name: /โครงงาน/ })).toBeNull()
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน').at(-1)!, new File(['%PDF-1'], 'ไฟล์ใหม่.pdf', { type: 'application/pdf' }))
    await user.click(await screen.findByRole('button', { name: 'อัปโหลด 1 ไฟล์' }))
    // The refetch after the upload can pass the 1 s default of findBy on a busy computer (seen under load); this one wait gets 5 s.
    expect(await screen.findByRole('button', { name: /ไฟล์ใหม่/ }, { timeout: 5000 })).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe('?sort=oldest'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cards()).toBe(11)
    await waitFor(() => expect(leaving()).toBe(false))
    await act(() => router.navigate(-1))
    expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
  }, 15_000) // the 5 s wait above runs inside this budget; the default 5 s would cut it off

  it('when one list fails, shows the other and says it is not complete', async () => {
    vi.mocked(listReceived).mockRejectedValueOnce(new Error('down'))
    const user = show()
    expect(await card(/โครงงาน/)).toBeInTheDocument()
    expect(screen.getByText('รายการด้านล่างยังไม่ครบ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await card(/ค่ายวิทย์/)).toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('a refresh that fails keeps the list, and does not call it incomplete', async () => {
    vi.mocked(setItemPublic).mockResolvedValue({ ok: true, data: undefined })
    const user = show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    vi.mocked(listPortfolio).mockRejectedValue(new Error('down'))
    await user.click(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' })) // reads the list again
    await waitFor(() => expect(listPortfolio).toHaveBeenCalledTimes(2))
    await act(() => new Promise((r) => setTimeout(r)))
    expect(cards()).toBe(3)
    expect(screen.queryByText('รายการด้านล่างยังไม่ครบ')).toBeNull()
    expect(screen.queryByRole('button', { name: 'ลองอีกครั้ง' })).toBeNull()
  })

  it('a retry that fails again leaves the focus on the heading', async () => {
    vi.mocked(listReceived).mockRejectedValue(new Error('down'))
    vi.mocked(listPortfolio).mockRejectedValue(new Error('down'))
    const user = show()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    await screen.findByRole('button', { name: 'ลองอีกครั้ง' })
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it('a failed load is never shown as an empty folder; an empty one still has the add card', async () => {
    vi.mocked(listReceived).mockRejectedValueOnce(new Error('down')).mockResolvedValue([])
    vi.mocked(listPortfolio).mockResolvedValue([])
    const user = show()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('ยังไม่มีเอกสาร')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เพิ่มไฟล์' })).toBeInTheDocument()
  })
})

describe('open document', () => {
  it('is in the address: a card opens it and Back closes it', async () => {
    const user = show()
    await user.click(await card(/ค่ายวิทย์/))
    expect(router.state.location.search).toBe('?doc=cert-c1')
    const panel = within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' }))
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c1')
    expect(panel.getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'ลบ' })).toBeNull()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('an unknown one leaves the folder open and says so', async () => {
    show('/me/documents?doc=item-none')
    expect(await screen.findByText('ไม่พบเอกสารนี้ในแฟ้ม')).toBeInTheDocument()
    expect(await card(/ค่ายวิทย์/)).toBeInTheDocument()
  })

  it('a certificate still being recorded cannot be shared or checked yet', async () => {
    show('/me/documents?doc=cert-c2')
    const panel = within(await screen.findByRole('dialog', { name: 'ค่ายกีฬา' }))
    expect(panel.getByText(/กำลังบันทึกเกียรติบัตรนี้/)).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /แชร์|ดาวน์โหลด/ })).toBeNull()
    expect(panel.queryByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toBeNull()
  })

  it('a revoked certificate can be saved and checked, not shared', async () => {
    vi.mocked(listReceived).mockResolvedValue([cert('c3', 'ค่ายเก่า', { status: 'revoked', ipfs_cid: 'bafy' })])
    show('/me/documents?doc=cert-c3')
    const panel = within(await screen.findByRole('dialog', { name: 'ค่ายเก่า' }))
    expect(panel.getByRole('button', { name: 'ดาวน์โหลด' })).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })

  const link = (id: string) => ({ id, url: `https://app/s/${id}`, expires_at: null, revoked_at: null, view_count: 0, created_at: '2026-12-01T00:00:00Z', last_viewed_at: null }) as ShareLink

  it('the links made before a certificate was revoked can still be cancelled, and no new one made', async () => {
    vi.mocked(listReceived).mockResolvedValue([cert('c3', 'ค่ายเก่า', { status: 'revoked', ipfs_cid: 'bafy' })])
    vi.mocked(listCertShareLinks).mockResolvedValueOnce([link('l1')]).mockResolvedValue([])
    vi.mocked(revokeShareLink).mockResolvedValue({ ok: true, data: { id: 'l1' } })
    const user = show('/me/documents?doc=cert-c3')
    await user.click(await screen.findByRole('button', { name: 'ลิงก์ที่สร้างไว้' }))
    const box = within(await screen.findByRole('dialog', { name: 'ลิงก์ที่สร้างไว้ “ค่ายเก่า”' }))
    await user.click(await box.findByRole('button', { name: 'ยกเลิกลิงก์' }))
    expect(revokeShareLink).toHaveBeenCalledWith('l1')
    expect(await box.findByText('ไม่มีลิงก์แชร์ของเอกสารนี้')).toBeInTheDocument()
    expect(box.queryByRole('button', { name: 'สร้างลิงก์แชร์' })).toBeNull()
  })

  it('a list of links that cannot be read says so, never that there are none', async () => {
    vi.mocked(listReceived).mockResolvedValue([cert('c3', 'ค่ายเก่า', { status: 'revoked' })])
    vi.mocked(listCertShareLinks).mockRejectedValueOnce(new Error('down'))
    const user = show('/me/documents?doc=cert-c3')
    await user.click(await screen.findByRole('button', { name: 'ลิงก์ที่สร้างไว้' }))
    const box = within(await screen.findByRole('dialog', { name: 'ลิงก์ที่สร้างไว้ “ค่ายเก่า”' }))
    expect(await box.findByRole('alert')).toHaveTextContent(msgOf('network_error').title)
    expect(box.queryByText('ไม่มีลิงก์แชร์ของเอกสารนี้')).toBeNull()
  })

  it.each(['verified', 'revoked'] as const)('an upload whose certificate is %s lists the links of the file and of the certificate', async (status) => {
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', { review_status: 'verified', certificate: { ...onChain, status } })])
    vi.mocked(listShareLinks).mockResolvedValueOnce([link('file')])
    vi.mocked(listCertShareLinks).mockResolvedValueOnce([link('cert')])
    const user = show('/me/documents?doc=item-p1')
    await user.click(await screen.findByRole('button', { name: 'แชร์' }))
    expect(await screen.findAllByRole('button', { name: 'ยกเลิกลิงก์' })).toHaveLength(2)
    expect(listShareLinks).toHaveBeenCalledWith('p1')
    expect(listCertShareLinks).toHaveBeenCalledWith('c9')
  })

  it('a verified upload offers the file that can be checked, and its technical details', async () => {
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', { review_status: 'verified', certificate: { id: 'c9', status: 'verified', ipfs_cid: 'bafy', doc_hash: '0xhash', cert_uid: '0xuid', tx_hash_issue: '0xtx' } as PortfolioItem['certificate'] })])
    show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    expect(panel.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(expect.arrayContaining(['แชร์', 'ดาวน์โหลดไฟล์ที่ตรวจสอบได้', 'เปิดดู', 'ลบ']))
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c9')
    expect(panel.getByRole('link', { name: 'ดูธุรกรรม', hidden: true })).toHaveAttribute('href', expect.stringMatching(/\/tx\/0xtx$/))
    for (const name of ['ดูธุรกรรม', 'bafy']) expect(panel.getByRole('link', { name, hidden: true })).toHaveClass('min-h-11') // 44px to press
  })

  it('an upload revoked on chain says so and can be checked', async () => {
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', { review_status: 'verified', certificate: { id: 'c9', status: 'revoked', ipfs_cid: 'bafy', doc_hash: '0xhash', cert_uid: '0xuid', tx_hash_issue: '0xtx' } as PortfolioItem['certificate'] })])
    show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    expect(panel.getByText('ถูกเพิกถอน', { selector: 'span.font-medium' })).toBeInTheDocument()
    expect(panel.queryByText('ผ่านการยืนยัน')).toBeNull()
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c9')
    for (const name of ['แชร์', 'เปิดดู', 'ลบ']) expect(panel.getByRole('button', { name })).toBeInTheDocument()
  })

  it('a failed switch goes back and says why, in the panel', async () => {
    vi.mocked(setItemPublic).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    await user.click(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' }))
    expect(setItemPublic).toHaveBeenCalledWith('p1', false)
    expect(await panel.findByRole('alert')).toBeInTheDocument()
    expect(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' })).toBeChecked()
  })

  it('the switch works while a download runs, and does not end it', async () => {
    let saved = (_: Result) => {}
    vi.mocked(saveDoc).mockReturnValue(new Promise((r) => { saved = r }))
    vi.mocked(setItemPublic).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', { certificate: onChain })])
    const user = show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    const download = panel.getByRole('button', { name: /ดาวน์โหลดไฟล์ที่ตรวจสอบได้/ })
    await user.click(download)
    await user.click(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' }))
    expect(setItemPublic).toHaveBeenCalledWith('p1', false)
    expect(await panel.findByRole('status')).toBeInTheDocument()
    expect(download).toHaveAttribute('aria-busy', 'true')
    await act(async () => saved({ ok: true, data: undefined }))
    expect(download).not.toHaveAttribute('aria-busy')
  })

  // The certificate made from an upload is in the shared folder whatever the switch says (apps/api publicPortfolio.ts).
  const STAYS = 'เกียรติบัตรที่บันทึกบนบล็อกเชนจากไฟล์นี้ยังแสดงในแฟ้มที่แชร์ แม้ไม่ได้ติ๊ก'
  const KEPT = 'เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วจะยังอยู่ในแฟ้มและตรวจสอบได้'
  const HIDDEN = 'ซ่อนผลงานจากแฟ้มที่แชร์แล้ว'
  it.each([
    { what: 'a file on the blockchain', over: { certificate: onChain }, visibility: 'link_only', note: STAYS, toast: 'ซ่อนไฟล์ผลงานแล้ว เกียรติบัตรบนบล็อกเชนยังแสดงอยู่', kept: KEPT },
    { what: 'the same in a folder nobody else can open', over: { certificate: onChain }, visibility: 'private', note: '', toast: HIDDEN, kept: KEPT },
    { what: 'a file that is not on the blockchain', over: {}, visibility: 'link_only', note: '', toast: HIDDEN, kept: null },
    { what: 'a file whose certificate is still being recorded', over: { certificate: { ...onChain, status: 'pending' } }, visibility: 'link_only', note: '', toast: HIDDEN, kept: null },
  ] as const)('says what others still see: $what', async ({ over, visibility, note, toast, kept }) => {
    vi.mocked(setItemPublic).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', over as Partial<PortfolioItem>)])
    const user = show('/me/documents?doc=item-p1', { visibility })
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    const box = panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' })
    expect(box).toHaveAccessibleDescription(note)
    await user.click(box)
    expect(await panel.findByText(toast)).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: 'ลบ' }))
    const ask = screen.getByRole('dialog', { name: 'ลบผลงาน' })
    if (kept) expect(ask).toHaveTextContent(kept)
    else expect(ask).not.toHaveTextContent('บล็อกเชน')
  })

  it('deleting asks first; a failure keeps the panel, success closes it', async () => {
    vi.mocked(deletePortfolioItem).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: undefined })
    const user = show('/me/documents?doc=item-p1')
    const remove = async () => {
      await user.click(within(await screen.findByRole('dialog', { name: 'โครงงาน' })).getByRole('button', { name: 'ลบ' }))
      await user.click(within(screen.getByRole('dialog', { name: 'ลบผลงาน' })).getByRole('button', { name: 'ลบผลงาน' }))
    }
    await remove()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?doc=item-p1')
    vi.mocked(listPortfolio).mockResolvedValue([])
    await remove()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByRole('button', { name: /โครงงาน/ })).toBeNull()
    expect(heading()).toHaveFocus()
    await waitFor(() => expect(screen.queryByText('ไม่พบเอกสารนี้ในแฟ้ม')).toBeNull()) // the address changes just before the page does
  })

  it('closing a panel opened here goes back, so no extra entry stays in the history', async () => {
    const user = show(['/elsewhere', '/me/documents?x=1'])
    await user.click(await card(/ค่ายวิทย์/))
    await user.click(within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })).getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('?x=1')
    await act(() => router.navigate(-1))
    expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
  })

  it('closing twice before the history answers goes back only once', async () => {
    const user = show(['/elsewhere', '/me/documents'])
    await user.click(await card(/ค่ายวิทย์/))
    const close = within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })).getByRole('button', { name: 'ปิด' })
    act(() => { close.click(); close.click() })
    expect(router.state.location.pathname).toBe('/me/documents')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('one that came with the address is closed in place', async () => {
    const user = show(['/elsewhere', '/me/documents?x=1&doc=cert-c1'])
    await user.click(within(await screen.findByRole('dialog', { name: 'ค่ายวิทย์' })).getByRole('button', { name: 'ปิด' }))
    expect(router.state.location.search).toBe('?x=1')
    await act(() => router.navigate(-1))
    expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
  })

  it.each(['ลบ', 'แสดงในแฟ้มที่แชร์'])('a failure after the person left is still told: %s', async (what) => {
    let answer = (_: Result) => {}
    const later = () => new Promise<Result>((r) => { answer = r })
    vi.mocked(deletePortfolioItem).mockImplementation(later)
    vi.mocked(setItemPublic).mockImplementation(later)
    const user = show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    if (what === 'ลบ') {
      await user.click(panel.getByRole('button', { name: 'ลบ' }))
      await user.click(within(screen.getByRole('dialog', { name: 'ลบผลงาน' })).getByRole('button', { name: 'ลบผลงาน' }))
    } else await user.click(panel.getByRole('checkbox', { name: what }))
    await act(() => router.navigate('/me/documents?doc=cert-c1'))
    await act(async () => answer({ ok: false, code: 'network_error' }))
    const next = within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })) // an open dialog has its own copy of the messages
    expect(await next.findByText(msgOf('network_error').title)).toBeInTheDocument()
    expect(next.getByRole('button', { name: 'ปิดข้อความ' })).toBeInTheDocument()
  })

  it('a late answer does not close the document opened meanwhile', async () => {
    let answer = (_: Result) => {}
    vi.mocked(deletePortfolioItem).mockReturnValue(new Promise((r) => { answer = r }))
    const user = show('/me/documents?doc=item-p1')
    await user.click(within(await screen.findByRole('dialog', { name: 'โครงงาน' })).getByRole('button', { name: 'ลบ' }))
    await user.click(within(screen.getByRole('dialog', { name: 'ลบผลงาน' })).getByRole('button', { name: 'ลบผลงาน' }))
    await act(() => router.navigate('/me/documents?doc=cert-c1'))
    await act(async () => answer({ ok: true, data: undefined }))
    expect(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })).toBeInTheDocument()
  })
})

describe('adding files', () => {
  const choose = async (user: ReturnType<typeof show>, ...files: File[]) => {
    await card(/ค่ายวิทย์/)
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน')[0]!, files)
    return within(screen.getByRole('dialog', { name: 'เพิ่มไฟล์' }))
  }

  it('sends each file once, under the name typed; a retry sends only what failed, then the panel closes', async () => {
    vi.mocked(uploadPortfolioFile).mockResolvedValueOnce({ ok: true, data: { id: 'n1', path: 'x' } }).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: { id: 'n2', path: 'y' } })
    const user = show()
    const panel = await choose(user, pdf('scan_001.pdf'), pdf('b.pdf'), new File(['<svg/>'], 'รูป.svg', { type: 'image/svg+xml' }))
    expect(router.state.location.search).toBe('?add=1')
    expect(panel.getByText('ไม่รองรับไฟล์ชนิดนี้', { exact: false })).toBeInTheDocument()
    expect(panel.getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual(['เปิด scan_001.pdf ในแท็บใหม่', 'เปิด b.pdf ในแท็บใหม่'])
    const name = panel.getAllByLabelText('ชื่อที่จะแสดง')[0]!
    await user.clear(name)
    await user.type(name, 'เกียรติบัตรค่ายภาษา')
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    expect(await screen.findByText('อัปโหลดเสร็จ 1 ไฟล์ รอตรวจสอบยืนยัน')).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: 'นำ รูป ออก' }))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' }))
    expect(await screen.findByText('อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(vi.mocked(uploadPortfolioFile).mock.calls.map((c) => c[1])).toEqual(['เกียรติบัตรค่ายภาษา', 'b', 'b'])
  })

  it('when no file could be uploaded, says so inside the panel until the list changes', async () => {
    vi.mocked(uploadPortfolioFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = show()
    const panel = await choose(user, pdf('a.pdf'), pdf('b.pdf'))
    const all = msgOf('upload_all_failed').detail
    const send = () => user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    await send()
    expect(await panel.findByText(all)).toBeInTheDocument()
    expect(screen.getAllByText(all)).toHaveLength(1) // no toast
    await user.click(panel.getByRole('button', { name: 'นำ b ออก' }))
    expect(screen.queryByText(all)).toBeNull()
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน').at(-1)!, pdf('c.pdf'))
    await send()
    expect(await panel.findByText(all)).toBeInTheDocument()
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน').at(-1)!, pdf('d.pdf'))
    expect(screen.queryByText(all)).toBeNull()
  })

  it.each(['a failed run', 'editing a name'])('a file added after %s is in the list', async (before) => {
    vi.mocked(uploadPortfolioFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = show()
    const panel = await choose(user, pdf('a.pdf'))
    if (before === 'a failed run') {
      await user.click(panel.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' }))
      await panel.findByText(msgOf('upload_all_failed').detail)
    } else await user.type(panel.getByLabelText('ชื่อที่จะแสดง'), ' ใหม่')
    // A browser's FileList is live: resetting the input empties the very list the handler was given. jsdom hands out a new one.
    const input = screen.getAllByLabelText('เลือกไฟล์ผลงาน').at(-1)!
    const live: Record<number, File> & { length: number } = { length: 1, 0: pdf('c.pdf') }
    Object.defineProperty(input, 'files', { configurable: true, get: () => live })
    Object.defineProperty(input, 'value', { configurable: true, get: () => 'c.pdf', set: () => { live.length = 0; delete live[0] } })
    fireEvent.change(input)
    expect(panel.getByRole('link', { name: 'เปิด c.pdf ในแท็บใหม่' })).toBeInTheDocument()
  })

  it('a run that ends in part says so inside the panel, until the list changes or the next run', async () => {
    const part = 'อัปโหลดเสร็จ 1 ไฟล์ รอตรวจสอบยืนยัน'
    const once = () => vi.mocked(uploadPortfolioFile).mockResolvedValueOnce({ ok: true, data: { id: 'n1', path: 'x' } }).mockResolvedValueOnce({ ok: false, code: 'network_error' })
    once()
    const user = show()
    const panel = await choose(user, pdf('a.pdf'), pdf('b.pdf'))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    await waitFor(() => expect(panel.getByRole('status')).toHaveTextContent(`${part}ไม่สำเร็จ 1 ไฟล์ ดูสาเหตุในรายการ`))
    expect(screen.getAllByText(part)).toHaveLength(1) // no toast over the buttons
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน').at(-1)!, pdf('c.pdf'))
    expect(screen.queryByText(part)).toBeNull()
    once()
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    expect(await panel.findByText(part)).toBeInTheDocument()
    vi.mocked(uploadPortfolioFile).mockReturnValue(new Promise(() => {}))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' }))
    expect(screen.queryByText(part)).toBeNull()
  })

  it('counts as waiting only the files that can be sent', async () => {
    const user = show()
    const panel = await choose(user, pdf('a.pdf'), new File(['<svg/>'], 'รูป.svg', { type: 'image/svg+xml' }))
    await user.click(panel.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: '1 ไฟล์รออยู่' }))
    await user.click(screen.getByRole('button', { name: 'นำ a ออก' }))
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByText(/ไฟล์รออยู่/)).toBeNull()
  })

  /** Starts an upload that the test answers; `leave` confirms the question a navigation raises during it. */
  const sending = async (...files: File[]) => {
    let answer = (_: Result<{ id: string; path: string }>) => {}
    vi.mocked(uploadPortfolioFile).mockImplementation(() => new Promise((r) => { answer = r }))
    const user = show()
    if (files.length === 0) files = [pdf('a.pdf')]
    const panel = await choose(user, ...files)
    await user.click(panel.getByRole('button', { name: `อัปโหลด ${files.length} ไฟล์` }))
    const leave = async () => user.click(await screen.findByRole('button', { name: /ออกจากหน้านี้/ }))
    const end = (r: Result<{ id: string; path: string }>) => answer(r)
    return { user, panel, leave, end, answer: (r: Result<{ id: string; path: string }>) => act(async () => end(r)) }
  }

  it('a run that ends in part after the person left the panel says so in a toast', async () => {
    const { leave, answer } = await sending(pdf('a.pdf'), pdf('b.pdf'))
    await act(() => router.navigate(-1))
    await leave()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await answer({ ok: true, data: { id: 'n', path: 'x' } })
    expect(await screen.findByText('ยังไม่ได้ส่ง 1 ไฟล์')).toBeInTheDocument()
    expect(uploadPortfolioFile).toHaveBeenCalledTimes(1)
  })

  it('a file that ends in the moment the panel goes away does not start the next one', async () => {
    const { leave, end } = await sending(pdf('a.pdf'), pdf('b.pdf'))
    await act(() => router.navigate(-1))
    const gone = new MutationObserver(() => {
      if (screen.queryByRole('list', { name: 'ไฟล์ที่เลือก' })) return
      gone.disconnect()
      end({ ok: true, data: { id: 'n', path: 'x' } }) // after the panel left the page, before React runs its passive effects
    })
    gone.observe(document.body, { childList: true, subtree: true })
    await leave()
    expect(await screen.findByText('ยังไม่ได้ส่ง 1 ไฟล์')).toBeInTheDocument()
    expect(uploadPortfolioFile).toHaveBeenCalledTimes(1)
  })

  it('a finished upload does not close what was opened meanwhile', async () => {
    const { user, leave, answer } = await sending()
    await act(() => router.navigate(-1))
    await leave()
    await user.click(await card(/ค่ายวิทย์/)) // asked once, on the way out of the panel
    await answer({ ok: true, data: { id: 'n', path: 'x' } })
    expect(await within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })).findByText('อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน')).toBeInTheDocument()
  })

  it('once the panel is left, a document opened during the run can be closed', async () => {
    const { user, leave } = await sending()
    await act(() => router.navigate(-1))
    await leave()
    await user.click(await card(/ค่ายวิทย์/))
    await user.click(within(await screen.findByRole('dialog', { name: 'ค่ายวิทย์' })).getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: /ออกจากหน้านี้/ })).toBeNull()
    expect(router.state.location.search).toBe('')
  })

  it.each(['the panel', 'the page'])('when every upload fails after the person left %s, a toast says so', async (what) => {
    const { leave, answer } = await sending()
    await act(() => (what === 'the panel' ? router.navigate(-1) : router.navigate('/me/profile')))
    await leave()
    await answer({ ok: false, code: 'network_error' })
    expect(await screen.findByText(msgOf('upload_all_failed').detail)).toBeInTheDocument()
  })

  it('stays locked until the folder has been read again', async () => {
    const { panel, answer } = await sending()
    vi.mocked(listPortfolio).mockReturnValue(new Promise(() => {}))
    await answer({ ok: true, data: { id: 'n', path: 'x' } })
    expect(panel.getByRole('button', { name: 'ปิด' })).toBeDisabled()
    expect(screen.getByRole('dialog', { name: 'เพิ่มไฟล์' })).toBeInTheDocument()
  })

  it('cannot be closed while sending; leaving stops after the file in flight', async () => {
    let answer = (_: Result<{ id: string; path: string }>) => {}
    vi.mocked(uploadPortfolioFile).mockImplementation((_f, _t, onProgress) => { onProgress?.(40); return new Promise((r) => { answer = r }) })
    const user = show()
    const panel = await choose(user, pdf('a.pdf'), pdf('b.pdf'))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    expect(panel.getByRole('progressbar', { name: 'ความคืบหน้า a.pdf' })).toHaveAttribute('aria-valuenow', '40')
    expect(panel.getByRole('button', { name: 'ปิด' })).toBeDisabled()
    await act(() => router.navigate('/me/profile'))
    expect(await screen.findByText(/ไฟล์ที่เหลือจะไม่ถูกอัปโหลด/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me/documents')
    await user.click(screen.getByRole('button', { name: /ออกจากหน้านี้/ }))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    await act(async () => answer({ ok: true, data: { id: 'n', path: 'x' } }))
    expect(uploadPortfolioFile).toHaveBeenCalledTimes(1)
  })

  it('closing before sending keeps the files, and the card says how many wait', async () => {
    const user = show()
    const panel = await choose(user, pdf('a.pdf'))
    await user.click(panel.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: '1 ไฟล์รออยู่' }))
    expect(screen.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' })).toBeEnabled()
  })
})

describe('selecting', () => {
  const start = async (user: ReturnType<typeof show>) => {
    await card(/ค่ายวิทย์/)
    await user.click(screen.getByRole('button', { name: 'เลือกหลายรายการ' }))
  }

  it('shares only what was picked, keeps it when that fails, and ends once there is a link', async () => {
    vi.mocked(createBundleShare).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: { id: 'l', url: 'https://app/s/tok', expires_at: null } })
    const user = show()
    await start(user)
    expect(screen.queryByRole('button', { name: 'เพิ่มไฟล์' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /ค่ายกีฬา/ })).toBeDisabled() // not on the blockchain yet
    await user.click(screen.getByRole('checkbox', { name: /ค่ายวิทย์/ }))
    await user.click(screen.getByRole('button', { name: /รอตรวจสอบยืนยัน 2/ })) // the filter hides it, the selection stays
    await user.click(screen.getByRole('checkbox', { name: /โครงงาน/ }))
    await user.click(screen.getByRole('button', { name: 'แชร์ที่เลือก' }))
    const box = within(screen.getByRole('dialog', { name: 'แชร์ 2 รายการ' }))
    expect(box.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['ค่ายวิทย์', 'โครงงาน'])
    await user.click(box.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(await box.findByRole('alert')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(createBundleShare).toHaveBeenLastCalledWith(['p1'], ['c1'], 7)
    expect(await box.findByDisplayValue('https://app/s/tok')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('checkbox', { name: /ค่ายวิทย์|โครงงาน/ })).toBeNull()
  })

  it('stops at 20 with the reason, and Escape leaves', async () => {
    vi.mocked(listReceived).mockResolvedValue(Array.from({ length: 21 }, (_, i) => cert(`n${i}`, `กิจกรรม ${i}`)))
    vi.mocked(listPortfolio).mockResolvedValue([])
    const user = show()
    await user.click(await screen.findByRole('button', { name: 'เลือกหลายรายการ' }))
    const boxes = screen.getAllByRole('checkbox')
    for (const b of boxes.slice(0, 20)) await user.click(b)
    expect(screen.getByText(/ครบ 20 รายการแล้ว/)).toBeInTheDocument()
    expect(boxes[20]).toBeDisabled()
    expect(boxes[0]).toBeEnabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'เลือกหลายรายการ' })).toHaveFocus()
  }, 15_000)

  it('counts what was really downloaded, and the button keeps its place while it works', async () => {
    let first = (_: { ok: true; data: undefined }) => {}
    vi.mocked(saveDoc).mockReturnValueOnce(new Promise((r) => { first = r })).mockResolvedValue({ ok: false, code: 'file_unavailable' })
    const user = show()
    await start(user)
    await user.click(screen.getByRole('checkbox', { name: /ค่ายวิทย์/ }))
    await user.click(screen.getByRole('checkbox', { name: /โครงงาน/ }))
    await user.click(screen.getByRole('button', { name: 'ดาวน์โหลด' }))
    const busy = screen.getByRole('button', { name: 'กำลังดาวน์โหลด…' })
    expect(busy).toBeEnabled() // a browser drops the focus of a disabled button
    await user.click(busy)
    first({ ok: true, data: undefined })
    expect(await screen.findByText('สำเร็จ 1 ไฟล์ ไม่สำเร็จ 1 ไฟล์')).toBeInTheDocument()
    expect(saveDoc).toHaveBeenCalledTimes(2)
  })
})

describe('sharing the folder', () => {
  it('gives the link of an open folder', async () => {
    const user = show()
    expect(screen.getByRole('link', { name: 'ดูแบบที่ผู้อื่นเห็น' })).toHaveAttribute('href', expect.stringMatching(/\/p\/abc123xyz0$/))
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    expect(screen.getByDisplayValue(/\/p\/abc123xyz0$/)).toBeInTheDocument()
  })
  it('a private folder gives no link, only the way to the setting', async () => {
    const user = show(undefined, { visibility: 'private' })
    expect(screen.queryByRole('link', { name: 'ดูแบบที่ผู้อื่นเห็น' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    const box = within(screen.getByRole('dialog', { name: 'แชร์แฟ้ม' }))
    expect(box.queryByRole('textbox')).toBeNull()
    expect(box.getByRole('link', { name: 'เปลี่ยนว่าใครเห็นแฟ้มได้' })).toHaveAttribute('href', '/me/profile#privacy')
  })
  it('a new account makes its first link here, without a change of level', async () => {
    vi.mocked(addShareSlug).mockResolvedValue({ ok: true, data: undefined })
    const user = show(undefined, { share_slug: null })
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    await user.click(screen.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(addShareSlug).toHaveBeenCalledWith('u1', expect.stringMatching(/^[a-z0-9]{10}$/))
    expect(updateProfile).not.toHaveBeenCalled()
  })
})
