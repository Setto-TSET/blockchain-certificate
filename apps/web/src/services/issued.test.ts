import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { institutionCounts } from './admin'
import { getMonthBars, getStaffNumbers, monthBars } from './dashboard'
import { getSummary } from './logs'

const db = vi.hoisted(() => ({ queries: [] as { table: string; calls: unknown[][] }[] }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const calls: unknown[][] = []
      db.queries.push({ table, calls })
      const query: Record<string, unknown> = { then: (done: (r: unknown) => void) => done({ data: [], error: null, count: 0 }) }
      for (const name of ['select', 'eq', 'in', 'is', 'not', 'gte', 'or', 'order', 'range', 'limit']) query[name] = (...a: unknown[]) => { calls.push([name, ...a]); return query }
      return query
    },
  },
}))

beforeEach(() => { db.queries = [] })
afterEach(() => { vi.unstubAllEnvs() })

// A retry writes issued_at before it has worked, so a row that failed or is still being sent has one too.
const ISSUED = ['in', 'status', ['verified', 'unclaimed', 'revoked']]
const certificates = () => db.queries.filter((q) => q.table === 'certificates').map((q) => q.calls)

it.each([
  ['the overview', () => getStaffNumbers()],
  ['the institution panel', () => institutionCounts('i1')],
  ['the summary of the logs', () => getSummary()],
])('%s counts a certificate as issued by its status', async (_, read) => {
  await read()
  expect(certificates()[0]).toContainEqual(ISSUED)
})

it('the revoked number of the summary is not narrowed', async () => {
  await getSummary()
  expect(certificates()[1]).not.toContainEqual(ISSUED)
})

it('the months count as issued only what was issued, and every revocation', () => {
  const at = '2026-01-05T10:00:00Z'
  const rows = (['pending', 'verified', 'revoked', 'failed', 'unclaimed'] as const).map((status) => ({ status, issued_at: at, revoked_at: status === 'revoked' ? at : null }))
  expect(monthBars(rows, ['2026-01'])).toEqual([{ month: '2026-01', issued: 3, revoked: 1 }])
})

it('a certificate falls in the month of the local calendar, also in the first hours of the 1st', () => {
  vi.stubEnv('TZ', 'Asia/Bangkok')
  // 1 January 03:00 and 1 February 03:00 in Thailand: the day before in UTC
  const rows = [{ status: 'verified' as const, issued_at: '2025-12-31T20:00:00Z', revoked_at: '2026-01-31T20:00:00Z' }]
  expect(monthBars(rows, ['2026-01', '2026-02'])).toEqual([{ month: '2026-01', issued: 1, revoked: 0 }, { month: '2026-02', issued: 0, revoked: 1 }])
})

it('reads the months from the local start of the first one, with the status of each row', async () => {
  vi.stubEnv('TZ', 'Asia/Bangkok')
  await getMonthBars(new Date('2026-12-15T12:00:00Z'))
  const [calls] = certificates()
  expect(calls).toContainEqual(['select', 'issued_at, revoked_at, status', { count: 'exact' }])
  expect(calls).toContainEqual(['or', 'issued_at.gte.2025-12-31T17:00:00.000Z,revoked_at.gte.2025-12-31T17:00:00.000Z'])
})
