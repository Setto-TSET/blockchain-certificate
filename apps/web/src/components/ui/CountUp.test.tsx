import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'

type Params = { onUpdate: () => void }
const animate = vi.fn((o: { v: number }, p: Params & { v: number }) => { o.v = p.v; p.onUpdate(); return { pause: vi.fn() } })
vi.mock('animejs', () => ({ animate }))
const { CountUp } = await import('./CountUp')

let seen: ((e: { isIntersecting: boolean }[]) => void) | undefined
class FakeIO { constructor(cb: (e: { isIntersecting: boolean }[]) => void) { seen = cb } observe() {} disconnect() {} }

const allowMotion = () => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.stubGlobal('IntersectionObserver', FakeIO)
}
afterEach(() => { Reflect.deleteProperty(window, 'matchMedia'); vi.unstubAllGlobals(); animate.mockClear(); seen = undefined })

describe('CountUp', () => {
  it('shows the final number under reduced motion and never animates', () => {
    render(<CountUp to={7} />)
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(animate).not.toHaveBeenCalled()
  })

  it('counts from 0 to the number once seen', () => {
    allowMotion()
    render(<CountUp to={7} />)
    expect(screen.getByText('7')).toBeInTheDocument() // before it is seen
    act(() => seen?.([{ isIntersecting: true }]))
    expect(animate).toHaveBeenCalledTimes(1)
    expect(screen.getByText('7')).toBeInTheDocument() // mocked animate jumps to the end
  })
})
