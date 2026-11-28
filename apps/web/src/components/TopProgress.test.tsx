import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DelayedBar } from './TopProgress'

describe('DelayedBar', () => {
  afterEach(() => vi.useRealTimers())
  it('appears only after 200 ms of loading, then completes and disappears', () => {
    vi.useFakeTimers()
    const { rerender } = render(<DelayedBar busy />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.getByRole('progressbar', { name: 'กำลังโหลด' })).toHaveAttribute('data-phase', 'run')
    rerender(<DelayedBar busy={false} />)
    act(() => { vi.advanceTimersByTime(10) })
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-phase', 'done')
    act(() => { vi.advanceTimersByTime(500) })
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
  it('a quick load never shows it', () => {
    vi.useFakeTimers()
    const { rerender } = render(<DelayedBar busy />)
    act(() => { vi.advanceTimersByTime(100) })
    rerender(<DelayedBar busy={false} />)
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})
