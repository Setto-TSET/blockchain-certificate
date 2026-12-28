import { describe, expect, it, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { getInstitutionDashboard, lastMonths, monthBars } from './dashboard'

vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

it('counts every certificate of an institution, though the database sends at most 1,000 rows a call', async () => {
  const statuses = Array.from({ length: 1050 }, (_, i) => ({ status: i < 1040 ? 'verified' : 'revoked' }))
  vi.mocked(supabase.from).mockImplementation((table: string) => {
    let from = 0, to = 999, limit = 1000
    const answer = () => table === 'certificates' ? { data: statuses.slice(from, Math.min(to + 1, from + limit, from + 1000)), count: 1050, error: null }
      : { data: table === 'institutions' ? { name: 'ก', status: 'approved' } : [], count: 0, error: null }
    const query: object = new Proxy({}, {
      get: (_, name: string) => name === 'then' ? (ok: (a: unknown) => unknown) => Promise.resolve(answer()).then(ok) : (...a: number[]) => {
        if (name === 'range') [from, to] = a
        if (name === 'limit') limit = a[0]
        return query
      },
    })
    return query as ReturnType<typeof supabase.from>
  })
  expect((await getInstitutionDashboard('i1')).certs).toMatchObject({ verified: 1040, revoked: 10 })
})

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
