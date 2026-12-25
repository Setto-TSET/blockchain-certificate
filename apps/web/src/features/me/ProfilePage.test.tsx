import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import { updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn() }))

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

beforeEach(() => { vi.mocked(updateProfile).mockReset().mockResolvedValue({ ok: true, data: undefined }) })

it('sends every change of every section in one request, and nothing else', async () => {
  const user = show({ share_slug: 'abc123xyz0' })
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
  await user.type(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' }), '0812345678')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' }))
  await user.click(screen.getByRole('checkbox', { name: 'ที่อยู่' }))
  await user.click(save())
  // share_slug is not sent: links already given out keep working.
  expect(sent()).toEqual([{ phone: '0812345678', visibility: 'link_only', privacy: { name: true, address: true, phone: false, email: false, education: true } }])
  expect(await screen.findByText('บันทึกข้อมูลส่วนตัวแล้ว')).toBeInTheDocument()
})

it('makes the first link when the folder opens to others, and tries a second code when the first is taken', async () => {
  vi.mocked(updateProfile).mockResolvedValueOnce({ ok: false, code: 'conflict' })
  const user = show()
  await user.click(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(save())
  expect(sent()).toEqual([1, 2].map(() => ({ visibility: 'public', share_slug: expect.stringMatching(/^[a-z0-9]{10}$/) })))
  expect(sent()[0]?.share_slug).not.toBe(sent()[1]?.share_slug)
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
