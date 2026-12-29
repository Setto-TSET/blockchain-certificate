import { afterEach, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StatusLegend } from './StatusLegend'

let show: (el: Element) => void = () => {}
function motionOn() {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
  const watched = new Map<Element, () => void>()
  vi.stubGlobal('IntersectionObserver', class {
    fire: (e: { isIntersecting: boolean }[]) => void
    constructor(fire: (e: { isIntersecting: boolean }[]) => void) { this.fire = fire }
    observe(el: Element) { watched.set(el, () => this.fire([{ isIntersecting: true }])) }
    disconnect() {}
  })
  show = (el) => act(() => { watched.get(el)!(); vi.advanceTimersByTime(1000) })
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const card = (name: string) => screen.getByRole('button', { name }).closest('li')!
const seal = (name: string) => card(name).querySelector('svg')!

it('each seal is stamped when its card comes into view, and again under the mouse', async () => {
  motionOn()
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<StatusLegend />)
  expect(seal('ตรวจสอบแล้ว').parentElement).toHaveClass('opacity-0')
  show(card('ตรวจสอบแล้ว'))
  expect(seal('ตรวจสอบแล้ว').parentElement).not.toHaveClass('opacity-0')
  expect(seal('หมดอายุ').parentElement).toHaveClass('opacity-0')
  const first = seal('ตรวจสอบแล้ว')
  await user.hover(card('ตรวจสอบแล้ว'))
  expect(seal('ตรวจสอบแล้ว')).not.toBe(first)
})

it('with reduced motion the seals are there at once and stay still', async () => {
  render(<StatusLegend />)
  const first = seal('ถูกเพิกถอน')
  expect(first.parentElement).not.toHaveClass('opacity-0')
  expect(document.querySelector('[data-lens]')).toBeNull()
  await userEvent.hover(card('ถูกเพิกถอน'))
  expect(seal('ถูกเพิกถอน')).toBe(first)
})

it('a card turns over to its meaning, and back; the side that is turned away is hidden from everyone', async () => {
  render(<StatusLegend />)
  const button = screen.getByRole('button', { name: 'หมดอายุ' })
  const meaning = screen.getByText('เอกสารถูกต้อง แต่เลยวันที่มีผลแล้ว')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(document.getElementById(button.getAttribute('aria-controls')!)).toContainElement(meaning)
  expect(meaning.closest('[inert]')).not.toBeNull()
  button.focus()
  await userEvent.keyboard('{Enter}')
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(meaning.closest('[inert]')).toBeNull()
  expect(screen.getByRole('button', { name: 'ถูกเพิกถอน' })).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(button)
  expect(meaning.closest('[inert]')).not.toBeNull()
})
