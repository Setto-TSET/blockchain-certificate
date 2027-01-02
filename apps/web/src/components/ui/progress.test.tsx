import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgressBar } from './ProgressBar'
import { StatCard } from './StatCard'

const motion = (reduce: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduce }))

describe('a figure on a tile', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

  it('counts up from zero and ends on the exact number within 0.4 s', () => {
    motion(false)
    render(<StatCard label="สมาชิก" value={1250} />)
    expect(screen.getByText('0')).toBeInTheDocument()
    wait(100)
    expect(screen.queryByText('0')).toBeNull()
    expect(screen.queryByText('1,250')).toBeNull()
    wait(320)
    expect(screen.getByText('1,250')).toBeInTheDocument()
  })

  it('goes on from the number on the screen when a newer one arrives', () => {
    motion(false)
    const { rerender, container } = render(<StatCard label="สมาชิก" value={1000} />)
    wait(450)
    rerender(<StatCard label="สมาชิก" value={1100} />)
    const now = () => Number(container.querySelector('.tabular')!.textContent!.replace(',', ''))
    expect(now()).toBe(1000)
    wait(100)
    expect(now()).toBeGreaterThan(1000)
    wait(350)
    expect(now()).toBe(1100)
  })

  it('stands still for people who asked for less motion', () => {
    motion(true)
    render(<StatCard label="สมาชิก" value={1250} />)
    expect(screen.getByText('1,250')).toBeInTheDocument()
  })
})

describe('ProgressBar', () => {
  it('says how far it is, and shows life only while the work goes on', () => {
    const { rerender } = render(<ProgressBar label="ความคืบหน้า" value={2} max={5} text="2 จาก 5 ใบ" running />)
    const bar = screen.getByRole('progressbar', { name: 'ความคืบหน้า' })
    expect(bar).toHaveAttribute('aria-valuenow', '2')
    expect(bar).toHaveAttribute('aria-valuemax', '5')
    expect(bar).toHaveAttribute('aria-valuetext', '2 จาก 5 ใบ')
    expect(bar.firstElementChild).toHaveStyle({ transform: 'translateX(-60%)' })
    expect(bar).toHaveAttribute('data-running')
    rerender(<ProgressBar label="ความคืบหน้า" value={5} max={5} />)
    expect(bar).not.toHaveAttribute('data-running')
    expect(bar.firstElementChild).toHaveStyle({ transform: 'translateX(-0%)' })
  })
})
