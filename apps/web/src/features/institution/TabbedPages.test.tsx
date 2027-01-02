import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { InstitutionSettingsPage, PeoplePage } from './TabbedPages'

const load = vi.hoisted(() => ({ members: vi.fn(async () => 1), requests: vi.fn(async () => 1) }))
vi.mock('./MembersPage', () => ({ MembersPage: () => {
  useQuery({ queryKey: ['members', 'i1'], queryFn: load.members, staleTime: 60_000 })
  return <><h1>สมาชิก</h1><input aria-label="ค้นหา" /><Link to="?tab=requests">ไปที่คำขอ</Link></>
} }))
vi.mock('./JoinRequestsPage', () => ({ JoinRequestsPage: () => {
  useQuery({ queryKey: ['join-requests', 'i1'], queryFn: load.requests, staleTime: 60_000 })
  return <h1>คำขอเข้าร่วมสถาบัน</h1>
} }))
vi.mock('./InstitutionInfoPage', () => ({ InstitutionInfoPage: () => <><h1>ข้อมูลสถาบัน</h1><input aria-label="อีเมล" /></> }))
vi.mock('./TemplatesPage', () => ({ TemplatesPage: () => <h1>แม่แบบเกียรติบัตร</h1> }))

const show = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

let search = ''
function Where() { search = useLocation().search; return null }

it.each([
  ['people', <PeoplePage key="p" />, 'สมาชิก', 'คำขอเข้าร่วมสถาบัน', '?tab=requests'],
  ['settings', <InstitutionSettingsPage key="s" />, 'ข้อมูลสถาบัน', 'แม่แบบเกียรติบัตร', '?tab=templates'],
])('%s: the second tab is in the URL and drops the first tab\'s search', async (_n, page, first, second, url) => {
  const user = userEvent.setup()
  show(<MemoryRouter initialEntries={['/?q=x']}><Where />{page}</MemoryRouter>)
  expect(screen.getByRole('heading', { name: first })).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: second }))
  expect(await screen.findByRole('heading', { name: second })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: first })).toBeNull()
  expect(search).toBe(url)
})
it('opens the second tab from a link', () => {
  show(<MemoryRouter initialEntries={['/?tab=requests']}><PeoplePage /></MemoryRouter>)
  expect(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.queryByRole('heading', { name: 'สมาชิก' })).toBeNull()
})
it('keeps what was typed but not saved while the other tab is open', async () => {
  const user = userEvent.setup()
  show(<MemoryRouter><InstitutionSettingsPage /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'a@x.th')
  await user.click(screen.getByRole('tab', { name: 'แม่แบบเกียรติบัตร' }))
  await user.click(screen.getByRole('tab', { name: 'ข้อมูลสถาบัน' }))
  expect(screen.getByRole('textbox', { name: 'อีเมล' })).toHaveValue('a@x.th')
})
it('a link inside a tab hands the focus to the tab it opens', async () => {
  const user = userEvent.setup()
  show(<MemoryRouter><PeoplePage /></MemoryRouter>)
  expect(document.body).toHaveFocus() // opening the page takes no focus
  await user.click(screen.getByRole('link', { name: 'ไปที่คำขอ' }))
  expect(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' })).toHaveFocus()
})
it('a tab shown again asks for current data and keeps what was typed', async () => {
  load.members.mockClear()
  load.requests.mockClear()
  const user = userEvent.setup()
  show(<MemoryRouter><PeoplePage /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: 'ค้นหา' }), 'มานะ')
  await user.click(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' }))
  expect(load.requests).toHaveBeenCalledTimes(1) // the first visit loads once, not twice
  await user.click(screen.getByRole('tab', { name: 'สมาชิก' }))
  expect(load.members).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('textbox', { name: 'ค้นหา' })).toHaveValue('มานะ')
  await user.click(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' }))
  expect(load.requests).toHaveBeenCalledTimes(2)
})
