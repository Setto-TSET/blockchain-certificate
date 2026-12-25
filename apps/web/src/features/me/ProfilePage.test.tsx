import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import { addShareSlug, updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn(), addShareSlug: vi.fn() }))

/** Renders again with another profile through the same providers, as a refetch of the signed-in user does. */
let refetched: (over: Partial<Profile>) => void

function show(over: Partial<Profile> = {}, at = '/me/profile') {
  const client = new QueryClient()
  const ui = (over: Partial<Profile>) => {
    const profile = { id: 'u1', role: 'learner', email: 'a@b.c', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'private', share_slug: null, skills: [], education_level: 'higher', ...over } as Profile
    return (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={{ session: null, profile, memberships: [], otpVerified: true, loading: false } as AuthState}>
          <MemoryRouter initialEntries={[at]}><ProfilePage /></MemoryRouter>
        </AuthContext.Provider>
        <Toaster />
      </QueryClientProvider>
    )
  }
  const { rerender } = render(ui(over))
  refetched = (next) => rerender(ui({ ...over, ...next }))
  return userEvent.setup()
}
const save = () => screen.getByRole('button', { name: 'บันทึก' })
const sent = () => vi.mocked(updateProfile).mock.calls.map((c) => c[1])

const slugs = () => vi.mocked(addShareSlug).mock.calls.map((c) => c[1])

beforeEach(() => {
  vi.mocked(updateProfile).mockReset().mockResolvedValue({ ok: true, data: undefined })
  vi.mocked(addShareSlug).mockReset().mockResolvedValue({ ok: true, data: undefined })
})

it('sends every change of every section in one request, and nothing else', async () => {
  const user = show({ share_slug: 'abc123xyz0' })
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
  await user.type(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' }), '0812345678')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' }))
  await user.click(screen.getByRole('checkbox', { name: 'ที่อยู่' }))
  await user.click(save())
  // No new link: links already given out keep working.
  expect(addShareSlug).not.toHaveBeenCalled()
  expect(sent()).toEqual([{ phone: '0812345678', visibility: 'link_only', privacy: { name: true, address: true, phone: false, email: false, education: true } }])
  expect(await screen.findByText('บันทึกข้อมูลส่วนตัวแล้ว')).toBeInTheDocument()
})

it('makes the first link when the folder opens to others, and tries a second code when the first is taken', async () => {
  vi.mocked(addShareSlug).mockResolvedValueOnce({ ok: false, code: 'conflict' })
  const user = show()
  await user.click(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(save())
  expect(slugs()).toEqual([1, 2].map(() => expect.stringMatching(/^[a-z0-9]{10}$/)))
  expect(slugs()[0]).not.toBe(slugs()[1])
  expect(sent()).toEqual([{ visibility: 'public' }])
})

it('saves nothing when the link cannot be made', async () => {
  vi.mocked(addShareSlug).mockResolvedValue({ ok: false, code: 'internal_error' })
  const user = show()
  await user.click(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(save())
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(updateProfile).not.toHaveBeenCalled()
})

it('an old value this save does not send cannot block making the folder private', async () => {
  const user = show({ phone: 'โทรหลังเลิกเรียน', last_name: '', visibility: 'public', share_slug: 'abc123xyz0' })
  await user.click(screen.getByRole('radio', { name: 'เฉพาะฉัน' }))
  await user.click(save())
  expect(sent()).toEqual([{ visibility: 'private' }])
})

it('each level is explained without a second name for it', () => {
  show()
  expect(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' })).toHaveAccessibleDescription('ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้')
  expect(screen.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' })).toHaveAccessibleDescription('เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้')
  expect(screen.getByRole('radio', { name: 'เฉพาะฉัน' })).toHaveAccessibleDescription('มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้')
})

it('sends the position of an educator', async () => {
  const user = show({ role: 'educator' })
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

it('a failed save keeps what was typed', async () => {
  vi.mocked(updateProfile).mockResolvedValue({ ok: false, code: 'network_error' })
  const user = show()
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  await user.click(save())
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมหญิงใหม่')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
})

it('#privacy goes to that section; staff read "ข้อมูลการทำงาน"', () => {
  show({ role: 'platform_admin' }, '/admin/profile#privacy')
  expect(screen.getByRole('heading', { name: 'ใครเห็นแฟ้มได้' })).toHaveFocus()
  expect(screen.getByRole('heading', { name: 'ข้อมูลการทำงาน' })).toBeInTheDocument()
  expect(screen.queryByText('กำลังศึกษา')).toBeNull()
})

it('a choice made elsewhere arrives while a name is typed: it shows, the name stays, and only the name is sent', async () => {
  const user = show({ share_slug: 'abc123xyz0', visibility: 'public' })
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  refetched({ visibility: 'private' })
  expect(screen.getByRole('radio', { name: 'เฉพาะฉัน' })).toBeChecked()
  expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมหญิงใหม่')
  await user.click(save())
  expect(sent()).toEqual([{ first_name: 'สมหญิงใหม่' }])
})

it('a new profile with nothing edited here is not an unsaved change', () => {
  show()
  refetched({ visibility: 'public', bio: 'จากอีกแท็บ' })
  expect(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' })).toBeChecked()
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
})
