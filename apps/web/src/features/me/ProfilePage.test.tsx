import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import { listPortfolio, listReceived, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { addShareSlug, updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn(), addShareSlug: vi.fn() }))

vi.mock('../../services/portfolio', async (orig) => ({ ...(await orig<typeof import('../../services/portfolio')>()), listPortfolio: vi.fn(), listReceived: vi.fn() }))

/** Renders again with another profile through the same providers, as a refetch of the signed-in user does. */
let refetched: (over: Partial<Profile>) => void

function show(over: Partial<Profile> = {}, at = '/me/profile') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = (over: Partial<Profile>) => {
    const profile = { id: 'u1', role: 'learner', email: 'a@b.c', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'private', share_slug: null, skills: [], education_level: 'higher', ...over } as Profile
    return (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={{ session: null, profile, memberships: [], otpVerified: true, loading: false } as AuthState}>
          <MemoryRouter initialEntries={[at]}>
            <Routes><Route path={at.split('#')[0]} element={<ProfilePage />} /></Routes>
          </MemoryRouter>
        </AuthContext.Provider>
        <Toaster />
      </QueryClientProvider>
    )
  }
  const { rerender } = render(ui(over))
  refetched = (next) => rerender(ui({ ...over, ...next }))
  return userEvent.setup()
}
type User = ReturnType<typeof userEvent.setup>
const save = () => screen.getByRole('button', { name: 'บันทึก' })
const openTab = (user: User, name: string) => user.click(screen.getByRole('tab', { name }))
/** The privacy dialog, from its tab. */
async function openPrivacy(user: User) {
  await openTab(user, 'ความเป็นส่วนตัว')
  await user.click(screen.getByRole('button', { name: /^ใครเห็นแฟ้มได้:/ }))
  return within(screen.getByRole('dialog', { name: 'ใครเห็นแฟ้มได้' }))
}
const phoneBox = () => screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' })
const count = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling
const sent = () => vi.mocked(updateProfile).mock.calls.map((c) => c[1])

const slugs = () => vi.mocked(addShareSlug).mock.calls.map((c) => c[1])

beforeEach(() => {
  vi.mocked(updateProfile).mockReset().mockResolvedValue({ ok: true, data: undefined })
  vi.mocked(addShareSlug).mockReset().mockResolvedValue({ ok: true, data: undefined })
  vi.mocked(listPortfolio).mockReset().mockResolvedValue([])
  vi.mocked(listReceived).mockReset().mockResolvedValue([])
})

it('the form sends every change of its tabs in one request, and nothing else', async () => {
  const user = show({ share_slug: 'abc123xyz0' })
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
  await user.type(phoneBox(), '0812345678')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
  await openTab(user, 'ข้อมูลการศึกษา')
  await user.type(screen.getByLabelText('สถานศึกษา'), 'มหาวิทยาลัย')
  await user.click(save())
  expect(sent()).toEqual([{ phone: '0812345678', university: 'มหาวิทยาลัย' }])
  expect(await screen.findByText('บันทึกข้อมูลส่วนตัวแล้ว')).toBeInTheDocument()
})

it('the privacy dialog sends only its own changes and keeps a link that was given out', async () => {
  const user = show({ share_slug: 'abc123xyz0' })
  const box = await openPrivacy(user)
  await user.click(box.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' }))
  await user.click(box.getByRole('checkbox', { name: 'ที่อยู่' }))
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(addShareSlug).not.toHaveBeenCalled()
  expect(sent()).toEqual([{ visibility: 'link_only', privacy: { name: true, address: true, phone: false, email: false, education: true } }])
  expect((await screen.findAllByText('บันทึกข้อมูลส่วนตัวแล้ว')).length).toBeGreaterThan(0)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('a dialog with nothing changed closes and sends nothing', async () => {
  const user = show()
  const box = await openPrivacy(user)
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(updateProfile).not.toHaveBeenCalled()
})

it('makes the first link when the folder opens to others, and tries a second code when the first is taken', async () => {
  vi.mocked(addShareSlug).mockResolvedValueOnce({ ok: false, code: 'conflict' })
  const user = show()
  const box = await openPrivacy(user)
  await user.click(box.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(slugs()).toEqual([1, 2].map(() => expect.stringMatching(/^[a-z0-9]{10}$/)))
  expect(slugs()[0]).not.toBe(slugs()[1])
  expect(sent()).toEqual([{ visibility: 'public' }])
})

it('saves nothing when the link cannot be made, and says so in the dialog', async () => {
  vi.mocked(addShareSlug).mockResolvedValue({ ok: false, code: 'internal_error' })
  const user = show()
  const box = await openPrivacy(user)
  await user.click(box.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(await box.findByRole('alert')).toBeInTheDocument()
  expect(box.getByRole('radio', { name: 'เปิดให้ทุกคน' })).toBeChecked()
  expect(updateProfile).not.toHaveBeenCalled()
})

it('an old value this save does not send cannot block making the folder private', async () => {
  const user = show({ phone: 'โทรหลังเลิกเรียน', last_name: '', visibility: 'public', share_slug: 'abc123xyz0' })
  const box = await openPrivacy(user)
  await user.click(box.getByRole('radio', { name: 'เฉพาะฉัน' }))
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(sent()).toEqual([{ visibility: 'private' }])
})

it('each level is explained without a second name for it', async () => {
  const user = show()
  const box = await openPrivacy(user)
  expect(box.getByRole('radio', { name: 'เปิดให้ทุกคน' })).toHaveAccessibleDescription('ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้')
  expect(box.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' })).toHaveAccessibleDescription('เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้')
  expect(box.getByRole('radio', { name: 'เฉพาะฉัน' })).toHaveAccessibleDescription('มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้')
})

it('the preview follows the ticks, and a cancelled choice is gone when the dialog opens again', async () => {
  const user = show({ phone: '0812345678' })
  let box = await openPrivacy(user)
  expect(box.queryByText('0812345678')).toBeNull()
  await user.click(box.getByRole('checkbox', { name: 'เบอร์โทรศัพท์' }))
  expect(box.getByText('0812345678')).toBeInTheDocument()
  await user.click(box.getByRole('button', { name: 'ยกเลิก' }))
  box = await openPrivacy(user)
  expect(box.getByRole('checkbox', { name: 'เบอร์โทรศัพท์' })).not.toBeChecked()
  expect(box.queryByText('0812345678')).toBeNull()
  expect(updateProfile).not.toHaveBeenCalled()
})

it('the preview says what it is, and shows the level of study with the education tick', async () => {
  const user = show()
  const box = await openPrivacy(user)
  expect(box.getByText('แบบที่ผู้อื่นเห็น')).toBeInTheDocument()
  expect(box.getByText('อุดมศึกษา')).toBeInTheDocument()
  await user.click(box.getByRole('checkbox', { name: 'ประวัติการศึกษา' }))
  expect(box.queryByText('อุดมศึกษา')).toBeNull()
})

it('the preview of a person with no name says so, as the public page does', async () => {
  const user = show({ first_name: '', last_name: null })
  const box = await openPrivacy(user)
  expect(box.getByText('ไม่เปิดเผยชื่อ')).toBeInTheDocument()
})

it('a choice put back to the saved one is not held: a later change made elsewhere shows and is not undone', async () => {
  const user = show({ share_slug: 'abc123xyz0', visibility: 'public' })
  const box = await openPrivacy(user)
  await user.click(box.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' }))
  await user.click(box.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(box.getByRole('checkbox', { name: 'ที่อยู่' }))
  await user.click(box.getByRole('checkbox', { name: 'ที่อยู่' }))
  refetched({ visibility: 'private', privacy: { name: true, address: true, phone: false, email: false, education: true } })
  expect(box.getByRole('radio', { name: 'เฉพาะฉัน' })).toBeChecked()
  expect(box.getByRole('checkbox', { name: 'ที่อยู่' })).toBeChecked()
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(updateProfile).not.toHaveBeenCalled()
})

it('the header card counts what the folder page shows', async () => {
  vi.mocked(listReceived).mockResolvedValue([
    { id: 'c1', status: 'verified' }, { id: 'c2', status: 'failed' }, { id: 'c3', status: 'verified' },
  ] as ReceivedCert[])
  vi.mocked(listPortfolio).mockResolvedValue([{ id: 'i1', title: 'งาน', mime_type: 'application/pdf', certificate: { id: 'c3' } }] as PortfolioItem[])
  show({ skills: ['ก', 'ข'] })
  expect(screen.getByRole('heading', { level: 1, name: 'สมหญิง ใจดี' })).toBeInTheDocument()
  await vi.waitFor(() => expect(count('เกียรติบัตร')).toHaveTextContent('1'))
  expect(count('ผลงาน')).toHaveTextContent('1')
  expect(count('ทักษะ')).toHaveTextContent('2')
})

it('a count is a dash while a list is not known, never 0', async () => {
  vi.mocked(listReceived).mockRejectedValue(new Error('offline'))
  const user = show()
  await openTab(user, 'ไฟล์ที่อัปโหลด')
  expect(await screen.findByText('ยังไม่มีไฟล์ที่อัปโหลด')).toBeInTheDocument()
  expect(count('เกียรติบัตร')).toHaveTextContent('–')
  expect(count('ผลงาน')).toHaveTextContent('–')
})

it('a failed file list says so, not that there are no files, and can be tried again without saving', async () => {
  vi.mocked(listPortfolio).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue([{ id: 'i1', title: 'ใบงาน', mime_type: 'image/png', certificate: null }] as PortfolioItem[])
  const user = show()
  await openTab(user, 'ไฟล์ที่อัปโหลด')
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.queryByText('ยังไม่มีไฟล์ที่อัปโหลด')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  expect(await screen.findByText('ใบงาน')).toBeInTheDocument()
  expect(screen.getByText('รูปภาพ')).toBeInTheDocument()
  expect(screen.getByRole('tabpanel')).toHaveFocus()
  expect(screen.queryByText('ข้อมูลเป็นปัจจุบันแล้ว')).toBeNull()
})

it('sends the position of an educator', async () => {
  const user = show({ role: 'educator' })
  await openTab(user, 'ข้อมูลการศึกษา')
  await user.type(screen.getByLabelText('ตำแหน่ง'), 'อาจารย์')
  await user.click(save())
  expect(sent()).toEqual([{ position: 'อาจารย์' }])
})

it('does not send a level of study that was never chosen', async () => {
  const user = show({ education_level: null })
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  await user.click(save())
  expect(sent()).toEqual([{ first_name: 'สมหญิงใหม่' }])
})

it('a clean form sends nothing and says it is up to date', async () => {
  const user = show()
  await user.click(save())
  expect(await screen.findByText('ข้อมูลเป็นปัจจุบันแล้ว')).toBeInTheDocument()
  expect(updateProfile).not.toHaveBeenCalled()
  expect(addShareSlug).not.toHaveBeenCalled()
})

it('says what is wrong at the field and goes to the first one', async () => {
  const user = show()
  await user.clear(screen.getByLabelText('นามสกุล'))
  await user.type(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' }), 'abc')
  await user.click(save())
  expect(screen.getByLabelText('นามสกุล')).toHaveFocus()
  expect(screen.getByLabelText('นามสกุล')).toHaveAccessibleDescription('ยังไม่ได้กรอกนามสกุล')
  expect(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' })).toHaveAccessibleDescription('เบอร์โทรศัพท์ไม่ถูกต้อง')
  expect(updateProfile).not.toHaveBeenCalled()
})

it('a bad phone found while another tab is open opens its tab and takes the focus', async () => {
  const user = show()
  await user.type(phoneBox(), 'abc')
  await openTab(user, 'ข้อมูลการศึกษา')
  await user.click(save())
  expect(screen.getByRole('tab', { name: 'ข้อมูลส่วนตัว' })).toHaveAttribute('aria-selected', 'true')
  expect(phoneBox()).toHaveFocus()
})

it('a failed save keeps what was typed', async () => {
  vi.mocked(updateProfile).mockResolvedValue({ ok: false, code: 'network_error' })
  const user = show()
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  await user.click(save())
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมหญิงใหม่')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
})

const onPrivacy = () => {
  expect(screen.getByRole('tab', { name: 'ความเป็นส่วนตัว' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('heading', { name: 'ความเป็นส่วนตัว' })).toHaveFocus()
}

it('#privacy opens that tab with the focus on its heading; staff read "ข้อมูลการทำงาน"', async () => {
  const user = show({ role: 'platform_admin' }, '/admin/profile#privacy')
  onPrivacy()
  await openTab(user, 'ข้อมูลการทำงาน')
  expect(screen.queryByText('กำลังศึกษา')).toBeNull()
})

it.each(['/me/profile', '/me/profile#privacy'])('the link of the share dialog on this page goes to the privacy tab from %s', async (at) => {
  const user = show({}, at)
  await openTab(user, 'ข้อมูลส่วนตัว')
  await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
  await user.click(within(screen.getByRole('dialog', { name: 'แชร์แฟ้ม' })).getByRole('link', { name: 'เปลี่ยนว่าใครเห็นแฟ้มได้' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  onPrivacy()
})

it('the share dialog shows first what others see', async () => {
  const user = show({ visibility: 'public', share_slug: 'abc123xyz0', university: 'มหาวิทยาลัย' })
  await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
  expect(within(screen.getByRole('dialog')).getByText('มหาวิทยาลัย')).toBeInTheDocument()
})

it('a choice made elsewhere arrives while a name is typed: it shows, the name stays, and only the name is sent', async () => {
  const user = show({ share_slug: 'abc123xyz0', visibility: 'public' })
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  refetched({ visibility: 'private' })
  await openTab(user, 'ความเป็นส่วนตัว')
  expect(screen.getByRole('button', { name: 'ใครเห็นแฟ้มได้: เฉพาะฉัน' })).toBeInTheDocument()
  expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมหญิงใหม่')
  await user.click(save())
  expect(sent()).toEqual([{ first_name: 'สมหญิงใหม่' }])
})

it('a choice made elsewhere while the dialog is open shows there and is not sent back', async () => {
  const user = show({ share_slug: 'abc123xyz0', visibility: 'public' })
  const box = await openPrivacy(user)
  await user.click(box.getByRole('checkbox', { name: 'ที่อยู่' }))
  refetched({ visibility: 'private' })
  expect(box.getByRole('radio', { name: 'เฉพาะฉัน' })).toBeChecked()
  await user.click(box.getByRole('button', { name: 'บันทึก' }))
  expect(sent()).toEqual([{ privacy: { name: true, address: true, phone: false, email: false, education: true } }])
})

it('a new profile with nothing edited here is not an unsaved change', () => {
  show()
  refetched({ visibility: 'public', bio: 'จากอีกแท็บ' })
  expect(screen.getByLabelText(/ข้อมูลส่วนตัวโดยสรุป/)).toHaveValue('จากอีกแท็บ')
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
})
