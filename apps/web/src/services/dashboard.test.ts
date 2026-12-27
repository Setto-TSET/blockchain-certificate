import { describe, expect, it } from 'vitest'
import { lastMonths, monthBars } from './dashboard'

describe('dashboard months', () => {
  it('lists the last n months oldest first, across a year boundary', () => {
    expect(lastMonths(3, new Date(2026, 0, 15))).toEqual(['2025-11', '2025-12', '2026-01'])
  })

  it('buckets issued and revoked dates into their month, ignoring months outside the window', () => {
    const bars = monthBars(
      [
        { status: 'verified', issued_at: '2026-01-05T10:00:00Z', revoked_at: null },
        { status: 'revoked', issued_at: '2026-01-20T10:00:00Z', revoked_at: '2026-02-01T10:00:00Z' },
        { status: 'verified', issued_at: '2024-01-01T00:00:00Z', revoked_at: null },
      ],
      ['2026-01', '2026-02'],
    )
    expect(bars).toEqual([{ month: '2026-01', issued: 2, revoked: 0 }, { month: '2026-02', issued: 0, revoked: 1 }])
  })
})
