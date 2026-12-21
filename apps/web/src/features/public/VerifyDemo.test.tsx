import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { VerifyDemo } from './VerifyDemo'

// jsdom has no AnimationEvent, so React listens for the prefixed name instead.
const runOut = (el: Element) => fireEvent(el, new Event('AnimationEvent' in window ? 'animationend' : 'webkitAnimationEnd', { bubbles: true }))
const pressed = () => screen.getAllByRole('button', { pressed: true })[0]!.textContent

describe('VerifyDemo autoplay (D-072)', () => {
  beforeEach(() => {
    // Motion allowed, card on screen.
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
    vi.stubGlobal('IntersectionObserver', class {
      cb: (e: { isIntersecting: boolean }[]) => void
      constructor(cb: (e: { isIntersecting: boolean }[]) => void) { this.cb = cb }
      observe() { this.cb([{ isIntersecting: true }]) }
      disconnect() {}
    })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const timer = () => document.querySelector('.seal-timer')

  it('moves to the next status when the timer runs out, and stops for good once the visitor picks one', async () => {
    render(<VerifyDemo ready />)
    expect(pressed()).toBe('ตรวจสอบแล้ว')
    await waitFor(() => expect(timer()).not.toBeNull(), { timeout: 3000 })
    runOut(timer()!)
    expect(pressed()).toBe('ถูกเพิกถอน')

    fireEvent.click(screen.getByRole('button', { name: 'หมดอายุ' }))
    expect(pressed()).toBe('หมดอายุ')
    expect(screen.queryByRole('button', { name: 'หยุดสลับอัตโนมัติ' })).toBeNull()
    await new Promise((r) => setTimeout(r, 1200))
    expect(timer()).toBeNull()
  })

  it('has a pause button, and the timer freezes while the pointer rests on the card', async () => {
    const { container } = render(<VerifyDemo ready />)
    await waitFor(() => expect(timer()).not.toBeNull(), { timeout: 3000 })
    fireEvent.pointerEnter(container.querySelector('[data-card]')!, { pointerType: 'mouse' })
    expect((timer() as HTMLElement).style.animationPlayState).toBe('paused')
    fireEvent.click(screen.getByRole('button', { name: 'หยุดสลับอัตโนมัติ' }))
    expect(timer()).toBeNull()
  })
})

describe('VerifyDemo under reduced motion', () => {
  it('never runs by itself', () => {
    // jsdom has no matchMedia, which the app reads as "reduce".
    render(<VerifyDemo ready />)
    expect(screen.queryByRole('button', { name: 'หยุดสลับอัตโนมัติ' })).toBeNull()
    expect(document.querySelector('.seal-timer')).toBeNull()
  })
})
