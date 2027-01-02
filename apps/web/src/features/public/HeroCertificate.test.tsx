import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { HeroCertificate, wants3D } from './HeroCertificate'

// Three.js needs a real WebGL context, which jsdom does not have.
let breaks = false
vi.mock('./CertificateScene', () => ({
  CertificateScene: ({ mode, floats }: { mode: string; floats: boolean }) => {
    if (breaks) throw new Error('context lost')
    return <canvas data-testid="scene" data-mode={mode} data-floats={floats} />
  },
}))

let wide = true
let reduced = false
let webgl: object | null = null
let seen: (inView: boolean) => void = () => {}
beforeEach(() => {
  wide = true
  reduced = false
  webgl = { getExtension: () => null }
  breaks = false
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') ? reduced : wide }))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(fire: (e: { isIntersecting: boolean }[]) => void) { seen = (isIntersecting) => act(() => fire([{ isIntersecting }])) }
    observe() {}
    disconnect() {}
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => webgl as never)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const hero = (props: Partial<Parameters<typeof HeroCertificate>[0]> = {}) => <HeroCertificate takesFiles busy={false} onFail={() => {}} {...props} />
const later = () => act(async () => { await vi.advanceTimersByTimeAsync(3000) })

it('only a wide screen with a graphics card and without reduced motion gets the 3D certificate', () => {
  expect(wants3D()).toBe(true)
  wide = false
  expect(wants3D()).toBe(false)
  wide = true
  reduced = true
  expect(wants3D()).toBe(false)
  reduced = false
  webgl = null
  expect(wants3D()).toBe(false)
})

it('the scene comes after the page, and is hidden from screen readers', async () => {
  render(hero())
  expect(screen.queryByTestId('scene')).not.toBeInTheDocument()
  await later()
  expect(screen.getByTestId('scene')).toBeInTheDocument()
  expect(screen.getByTestId('scene').closest('[aria-hidden=true]')).not.toBeNull()
})

it('it floats while it is on the screen, and one button stops it (WCAG 2.2.2)', async () => {
  render(hero())
  expect(screen.queryByRole('button')).not.toBeInTheDocument() // nothing moves yet
  await later()
  const floats = () => screen.getByTestId('scene').dataset.floats
  expect(floats()).toBe('true')
  seen(false) // scrolled away
  expect(floats()).toBe('false')
  seen(true)
  expect(floats()).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'หยุดการเคลื่อนไหว' }))
  expect(floats()).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'เล่นการเคลื่อนไหว' }))
  expect(floats()).toBe('true')
})

it('when it breaks the page is told, so the space for it can close', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  breaks = true
  const onFail = vi.fn()
  render(hero({ onFail }))
  await later()
  expect(onFail).toHaveBeenCalledOnce()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('the seal waits while a file is dragged over the page, and while files are checked', async () => {
  const { rerender } = render(hero())
  await later()
  const mode = () => screen.getByTestId('scene').dataset.mode
  expect(mode()).toBe('rest')
  fireEvent.dragOver(document.body, { dataTransfer: { types: ['text/plain'] } }) // selected text, not a file
  expect(mode()).toBe('rest')
  fireEvent.dragOver(document.body, { dataTransfer: { types: ['Files'] } })
  expect(mode()).toBe('ready')
  await later() // the file left the window or was dropped: no more dragover
  expect(mode()).toBe('rest')
  rerender(hero({ takesFiles: false, busy: true }))
  expect(mode()).toBe('checking')
  rerender(hero({ takesFiles: false })) // the code form is open
  fireEvent.dragOver(document.body, { dataTransfer: { types: ['Files'] } })
  expect(mode()).toBe('rest')
})
