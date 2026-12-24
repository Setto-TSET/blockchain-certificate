import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { PublicHeader } from './PublicChrome'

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
