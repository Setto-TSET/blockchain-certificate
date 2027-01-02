import { afterEach, expect, it, vi } from 'vitest'
import { compareInBackground } from './compare'
import { comparePages } from './image'

const white = { data: new Uint8ClampedArray(64 * 48 * 4).fill(255), width: 64, height: 48 }
afterEach(() => vi.unstubAllGlobals())

it('the comparison runs in a worker, which is closed after its answer', async () => {
  const answer = { score: 1, tiles: [], regions: [] }
  const close = vi.fn()
  const sent = vi.fn()
  vi.stubGlobal('Worker', class {
    onmessage: ((e: { data: unknown }) => void) | null = null
    postMessage(m: unknown) { sent(m); queueMicrotask(() => this.onmessage?.({ data: answer })) }
    terminate = close
  })
  expect(await compareInBackground(white, white, [])).toBe(answer)
  expect(sent).toHaveBeenCalledWith([white, white, []])
  expect(close).toHaveBeenCalledOnce()
})

it('a browser without workers still gets its answer', async () => {
  vi.stubGlobal('Worker', undefined)
  expect(await compareInBackground(white, white, [])).toEqual(comparePages(white, white, []))
})

it('a worker that fails to start does not end the check', async () => {
  const close = vi.fn()
  vi.stubGlobal('Worker', class {
    onerror: ((e: unknown) => void) | null = null
    postMessage() { queueMicrotask(() => this.onerror?.(new Event('error'))) }
    terminate = close
  })
  expect(await compareInBackground(white, white, [])).toEqual(comparePages(white, white, []))
  expect(close).toHaveBeenCalledOnce()
})
