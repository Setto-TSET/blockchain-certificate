import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { defaultStaleTime, markDataChanged } from './freshness'

describe('defaultStaleTime', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }) })
  afterEach(() => { vi.useRealTimers() })

  /** Opens a page that shows the list, then leaves it. */
  async function visit(qc: QueryClient, queryFn: () => Promise<string>) {
    const stop = new QueryObserver(qc, { queryKey: ['list'], queryFn }).subscribe(() => {})
    await vi.advanceTimersByTimeAsync(10)
    stop()
  }

  it('reuses data for 30 s, asks again after that or as soon as something was saved', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { staleTime: defaultStaleTime } } })
    const load = vi.fn().mockResolvedValue('x')
    await visit(qc, load)
    await visit(qc, load)
    expect(load).toHaveBeenCalledTimes(1)
    markDataChanged()
    await vi.advanceTimersByTimeAsync(1)
    await visit(qc, load)
    expect(load).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(30_000)
    await visit(qc, load)
    expect(load).toHaveBeenCalledTimes(3)
    qc.clear()
  })
})
