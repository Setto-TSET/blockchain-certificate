import { expect, it, vi } from 'vitest'
import themeScript from '../../../public/theme.js?raw'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { PublicHeader, type HeaderKind } from './PublicChrome'

vi.mock('../notifications/NotificationBell', () => ({ NotificationBell: () => null }))

const renderHeader = (kind?: 'bare') => render(<MemoryRouter initialEntries={['/search']}><PublicHeader kind={kind} /></MemoryRouter>)
const menu = () => document.getElementById('public-menu')!

it('the phone menu opens, closes with Escape and gives the keyboard back to its button', async () => {
  const user = userEvent.setup()
  renderHeader()
  const button = screen.getByRole('button', { name: 'เมนู' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(menu()).toHaveClass('hidden')
  await user.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(menu()).not.toHaveClass('hidden')
  await user.tab()
  await user.keyboard('{Escape}')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(button).toHaveFocus()
})

it('Escape closes the phone menu when the focus is outside it (Safari does not focus a clicked button)', async () => {
  const user = userEvent.setup()
  renderHeader()
  const button = screen.getByRole('button', { name: 'เมนู' })
  await user.click(button)
  button.blur()
  expect(document.body).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(button).toHaveFocus()
  // Closed: Escape is somebody else's key again.
  button.blur()
  await user.keyboard('{Escape}')
  expect(document.body).toHaveFocus()
})

it('closes when a link is followed', async () => {
  const user = userEvent.setup()
  renderHeader()
  await user.click(screen.getByRole('button', { name: 'เมนู' }))
  await user.click(screen.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }))
  expect(screen.getByRole('button', { name: 'เมนู' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('aria-current', 'page')
})

it('the second sign-in step shows the logo only', () => {
  renderHeader('bare')
  expect(screen.getByRole('link', { name: /CertChain/ })).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

function State() {
  return <p>state {JSON.stringify(useLocation().state)}</p>
}

it('keeps the return address when เข้าสู่ระบบ is clicked on a sign-in page', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={[{ pathname: '/admin/login', state: { from: '/admin/users' } }]}><PublicHeader kind="guest" /><State /></MemoryRouter>)
  await user.click(screen.getByRole('link', { name: 'เข้าสู่ระบบ' }))
  expect(screen.getByText('state {"from":"/admin/users"}')).toBeInTheDocument()
})

const profile = { id: 'u1', role: 'learner', first_name: 'ธนกร', last_name: 'ใจดี', email: 't@x.th', avatar_url: null } as Profile
const auth: AuthState = { session: { user: { id: 'u1' }, access_token: 'x' } as Session, profile, memberships: [], otpVerified: true, loading: false }
const renderSignedIn = (kind?: HeaderKind) => render(<AuthContext.Provider value={auth}><MemoryRouter><PublicHeader kind={kind} /></MemoryRouter></AuthContext.Provider>)

it('signed in, the check and search links stay on screen on a phone', () => {
  renderSignedIn()
  const nav = screen.getByRole('navigation', { name: 'เมนูสาธารณะ' })
  const links = [screen.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }), screen.getByRole('link', { name: 'ค้นหา' })]
  expect(links.map((l) => l.getAttribute('href'))).toEqual(['/verify', '/search'])
  // jsdom applies no Tailwind, so look for any hiding class, with or without a breakpoint prefix.
  for (const el of [nav, ...links]) expect(el.className).not.toMatch(/\bhidden\b/)
  expect(screen.queryByRole('link', { name: 'เข้าสู่ระบบ' })).not.toBeInTheDocument()
})

it('a session that still waits for its second step shows the visitor menu', () => {
  const waiting: AuthState = { ...auth, profile: { ...profile, two_factor_enabled: true }, otpVerified: false }
  render(<AuthContext.Provider value={waiting}><MemoryRouter><PublicHeader /></MemoryRouter></AuthContext.Provider>)
  expect(screen.getByRole('link', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^บัญชีของฉัน/ })).not.toBeInTheDocument()
})

it('a sign-in page shows the visitor menu even with a session', () => {
  renderSignedIn('guest')
  expect(screen.getByRole('button', { name: 'เมนู' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^บัญชีของฉัน/ })).not.toBeInTheDocument()
})

it('the second sign-in step shows the logo only even with a session', () => {
  renderSignedIn('bare')
  expect(within(screen.getByRole('banner')).getAllByRole('link')).toHaveLength(1)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

it('a visitor switches the theme from the header, and the switch follows a change made elsewhere', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {} })) // a device in dark mode
  new Function(themeScript)()
  renderHeader()
  const dark = screen.getByRole('switch', { name: 'ธีมมืด' })
  expect(dark).toBeChecked()
  await user.click(dark)
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(localStorage.getItem('certchain-theme')).toBe('light')
  expect(dark).not.toBeChecked()
  // Another tab, or the picker in the profile menu.
  await act(async () => { window.dispatchEvent(new CustomEvent('certchain-theme', { detail: 'dark' })) })
  expect(dark).toBeChecked()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.unstubAllGlobals()
})
