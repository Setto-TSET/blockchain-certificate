import { afterEach, describe, expect, it, vi } from 'vitest'
import { dismissToast, notifyResult, subscribeToasts, type Toast } from './notify'

describe('notifyResult', () => {
  afterEach(() => vi.useRealTimers())
  it('success toast disappears after 4 s; error toast stays with catalogue text', () => {
    vi.useFakeTimers()
    let seen: Toast[] = []
    const stop = subscribeToasts((t) => { seen = t })
    notifyResult({ ok: true, data: 1 }, 'บันทึกแล้ว')
    notifyResult({ ok: false, code: 'rate_limited' }, 'ไม่ใช้')
    expect(seen.map((t) => [t.kind, t.title])).toEqual([['success', 'บันทึกแล้ว'], ['error', 'ทำรายการถี่เกินไป']])
    vi.advanceTimersByTime(4000)
    expect(seen.map((t) => t.kind)).toEqual(['error'])
    dismissToast(seen[0]!.id)
    expect(seen).toEqual([])
    stop()
  })
})
