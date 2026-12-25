import { beforeEach, describe, expect, it, vi } from 'vitest'
import { institutionCounts } from './admin'
import { getMonthBars, getRoleCounts, getStaffNumbers, lastMonths, monthBars } from './dashboard'
import { getSummary } from './logs'

/** Each query as `table.method(arguments)…`, and what it answers. */
const db = vi.hoisted(() => ({ asked: [] as string[], reply: { data: [], count: 0, error: null } as { data: unknown[]; count: number | null; error: unknown } }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      let text = table
      const q: object = new Proxy({}, {
        get: (_, name) => name === 'then'
          ? (ok: (v: unknown) => void) => { db.asked.push(text); ok(text.startsWith('chain_txs') ? { data: [], count: 0, error: null } : db.reply) }
          : (...args: unknown[]) => { text += `.${String(name)}(${args.map((a) => JSON.stringify(a)).join(',')})`; return q },
      })
      return q
    },
  },
}))
beforeEach(() => { db.asked = []; db.reply = { data: [], count: 7, error: null } })
const ISSUED = '.in("status",["verified","unclaimed","revoked"])'

describe('the numbers for staff', () => {
  it('count what they say: accounts that are there, those seen in the last minutes, and certificates that were really issued', async () => {
    expect(await getStaffNumbers(new Date('2026-12-25T12:00:00Z'))).toEqual({ members: 7, online: 7, institutions: 7, issued: 7 })
    const [members, online, institutions, issued] = db.asked
    expect(members).toMatch(/^profiles\..*\.is\("deleted_at",null\)\.in\("role",\["learner","educator"\]\)$/)
    expect(online).toMatch(/^profiles\..*\.is\("deleted_at",null\)\.gte\("last_seen_at","2026-12-25T11:5\d:00\.000Z"\)$/)
    expect(institutions).toMatch(/^institutions\..*\.eq\("status","approved"\)$/)
    expect(issued).toContain(ISSUED) // a try that failed also has an issued_at
  })

  it('every role has its own count, without deleted accounts', async () => {
    expect((await getRoleCounts()).map((r) => r.role)).toEqual(['learner', 'educator', 'institution_admin', 'platform_admin', 'super_admin'])
    expect(db.asked).toHaveLength(5)
    for (const q of db.asked) expect(q).toContain('.is("deleted_at",null).eq("role",')
  })

  it('the months and the panel of an institution leave out what was never issued, too', async () => {
    db.reply = { data: [], count: 0, error: null }
    await getMonthBars()
    await institutionCounts('i1')
    expect(db.asked.filter((q) => q.startsWith('certificates'))).toEqual([expect.stringContaining(ISSUED), expect.stringContaining(ISSUED)])
  })

  it('the summary of the logs counts the same way', async () => {
    expect(await getSummary('2026-12-01T00:00:00Z')).toMatchObject({ newUsers: 7, newInstitutions: 7, issued: 7, revoked: 7 })
    const [issued, revoked] = db.asked.filter((q) => q.startsWith('certificates'))
    expect(issued).toContain(ISSUED)
    expect(issued).toContain('.gte("issued_at","2026-12-01T00:00:00Z")')
    expect(revoked).toContain('.gte("revoked_at","2026-12-01T00:00:00Z")')
    db.reply = { data: [], count: null, error: null }
    await expect(getSummary()).rejects.toThrow('count missing')
  })

  it('a missing count is an error, not 0', async () => {
    db.reply = { data: [], count: null, error: null }
    await expect(getStaffNumbers()).rejects.toThrow()
    await expect(getRoleCounts()).rejects.toThrow()
    await expect(institutionCounts('i1')).rejects.toThrow()
    db.reply = { data: [], count: 3, error: new Error('x') }
    await expect(getStaffNumbers()).rejects.toThrow('x')
  })
})

describe('dashboard months', () => {
  it('lists the last n months oldest first, across a year boundary', () => {
    expect(lastMonths(3, new Date(2026, 0, 15))).toEqual(['2025-11', '2025-12', '2026-01'])
  })

  it('buckets issued and revoked dates into their month, ignoring months outside the window', () => {
    const bars = monthBars(
      [
        { issued_at: '2026-01-05T10:00:00Z', revoked_at: null },
        { issued_at: '2026-01-20T10:00:00Z', revoked_at: '2026-02-01T10:00:00Z' },
        { issued_at: '2024-01-01T00:00:00Z', revoked_at: null },
      ],
      ['2026-01', '2026-02'],
    )
    expect(bars).toEqual([{ month: '2026-01', issued: 2, revoked: 0 }, { month: '2026-02', issued: 0, revoked: 1 }])
  })
})
