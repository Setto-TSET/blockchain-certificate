import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { InstitutionSettingsPage, PeoplePage } from './TabbedPages'

vi.mock('./MembersPage', () => ({ MembersPage: () => <><h1>สมาชิก</h1><Link to="?tab=requests">ไปที่คำขอ</Link></> }))
vi.mock('./JoinRequestsPage', () => ({ JoinRequestsPage: () => <h1>คำขอเข้าร่วมสถาบัน</h1> }))
vi.mock('./InstitutionInfoPage', () => ({ InstitutionInfoPage: () => <><h1>ข้อมูลสถาบัน</h1><input aria-label="อีเมล" /></> }))
vi.mock('./TemplatesPage', () => ({ TemplatesPage: () => <h1>แม่แบบเกียรติบัตร</h1> }))

let search = ''
function Where() { search = useLocation().search; return null }

it.each([
  ['people', <PeoplePage key="p" />, 'สมาชิก', 'คำขอเข้าร่วมสถาบัน', '?tab=requests'],
  ['settings', <InstitutionSettingsPage key="s" />, 'ข้อมูลสถาบัน', 'แม่แบบเกียรติบัตร', '?tab=templates'],
])('%s: the second tab is in the URL and drops the first tab\'s search', async (_n, page, first, second, url) => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/?q=x']}><Where />{page}</MemoryRouter>)
  expect(screen.getByRole('heading', { name: first })).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: second }))
  expect(await screen.findByRole('heading', { name: second })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: first })).toBeNull()
  expect(search).toBe(url)
})
it('opens the second tab from a link', () => {
  render(<MemoryRouter initialEntries={['/?tab=requests']}><PeoplePage /></MemoryRouter>)
  expect(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.queryByRole('heading', { name: 'สมาชิก' })).toBeNull()
})
it('keeps what was typed but not saved while the other tab is open', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><InstitutionSettingsPage /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: 'อีเมล' }), 'a@x.th')
  await user.click(screen.getByRole('tab', { name: 'แม่แบบเกียรติบัตร' }))
  await user.click(screen.getByRole('tab', { name: 'ข้อมูลสถาบัน' }))
  expect(screen.getByRole('textbox', { name: 'อีเมล' })).toHaveValue('a@x.th')
})
it('a link inside a tab hands the focus to the tab it opens', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><PeoplePage /></MemoryRouter>)
  expect(document.body).toHaveFocus() // opening the page takes no focus
  await user.click(screen.getByRole('link', { name: 'ไปที่คำขอ' }))
  expect(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' })).toHaveFocus()
})
