import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const animate = vi.fn(() => ({ revert: vi.fn() }))
const onScroll = vi.fn((o: unknown) => o)
vi.mock('animejs', () => ({ animate, onScroll }))

const { useReveal } = await import('./useReveal')

function List({ ready = true }: { ready?: boolean }) {
  const ref = useReveal<HTMLUListElement>(ready)
  return <ul ref={ref}><li>a</li><li>b</li></ul>
}

const allowMotion = () => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
}

afterEach(() => { Reflect.deleteProperty(window, 'matchMedia'); animate.mockClear(); onScroll.mockClear() })

describe('useReveal', () => {
  it('does nothing under reduced motion (jsdom default)', () => {
    render(<List />)
    expect(animate).not.toHaveBeenCalled()
  })

  it('animates the children on scroll when motion is allowed', () => {
    allowMotion()
    const { container } = render(<List />)
    expect(animate).toHaveBeenCalledTimes(1)
    const [targets, params] = animate.mock.calls[0] as unknown as [HTMLCollection, { autoplay: { target: Element; repeat: boolean } }]
    expect(targets).toBe(container.querySelector('ul')!.children)
    expect(params.autoplay.target).toBe(container.querySelector('ul'))
    expect(params.autoplay.repeat).toBe(false)
  })

  it('waits until ready', () => {
    allowMotion()
    render(<List ready={false} />)
    expect(animate).not.toHaveBeenCalled()
  })
})
