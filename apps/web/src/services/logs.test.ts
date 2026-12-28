import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { getStaffNumbers } from './dashboard'
import { getSummary } from './logs'

vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

/** Each table answers every query with the same count; the calls are written down with the table. */
function db(count: (table: string) => number | null) {
  const calls: unknown[][] = []
  vi.mocked(supabase.from).mockImplementation(((table: string) => {
    const answer = { data: [], count: count(table), error: null }
    const query: object = new Proxy({}, {
      get: (_, name: string) => (name === 'then'
        ? (ok: (a: unknown) => unknown) => Promise.resolve(answer).then(ok)
        : (...args: unknown[]) => { calls.push([table, name, ...args]); return query }),
    })
    return query
  }) as unknown as typeof supabase.from)
  return calls
}

beforeEach(() => vi.clearAllMocks())

describe('the numbers of the staff pages', () => {
  it('the institutions counted leave out the issuer of the platform itself', async () => {
    const calls = db(() => 3)
    expect((await getStaffNumbers()).institutions).toBe(3)
    expect(calls).toContainEqual(['institutions', 'eq', 'is_platform', false])
  })

  it('a summary without a total is an error, not a 0', async () => {
    db((table) => (table === 'chain_txs' ? 0 : null))
    await expect(getSummary()).rejects.toThrow('count missing')
  })
})

it('the new institutions of the summary leave out the issuer of the platform itself', async () => {
  const calls = db(() => 0)
  await getSummary()
  expect(calls).toContainEqual(['institutions', 'eq', 'is_platform', false])
})
