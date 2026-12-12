import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { tilt } from './tilt'

const allowMotion = () => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
}
afterEach(() => { Reflect.deleteProperty(window, 'matchMedia') })

function Card() {
  return <div data-testid="c" className="tilt" {...tilt}>x</div>
}

function setup() {
  const { getByTestId } = render(<Card />)
  const el = getByTestId('c')
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} })
  return el
}

describe('tilt', () => {
  it('tilts toward a mouse pointer', () => {
    allowMotion()
    const el = setup()
    fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 200, clientY: 50 })
    expect(el.style.getPropertyValue('--ry')).toBe('3.00deg')
    expect(el.style.getPropertyValue('--mx')).toBe('100%')
  })

  it('ignores touch', () => {
    allowMotion()
    const el = setup()
    fireEvent.pointerMove(el, { pointerType: 'touch', clientX: 200, clientY: 50 })
    expect(el.style.getPropertyValue('--ry')).toBe('')
  })

  it('does nothing under reduced motion', () => {
    const el = setup()
    fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 200, clientY: 50 })
    expect(el.style.getPropertyValue('--ry')).toBe('')
  })

  it('resets on leave', () => {
    allowMotion()
    const el = setup()
    fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 200, clientY: 50 })
    fireEvent.pointerLeave(el, { pointerType: 'mouse' })
    expect(el.style.getPropertyValue('--ry')).toBe('')
  })
})
