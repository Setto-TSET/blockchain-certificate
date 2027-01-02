import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listAllIssued } from './certificates'

type Row = { id: string; created_at: string; metadata: unknown }
const db = vi.hoisted(() => ({ rows: [] as unknown[], cap: 1000, count: null as number | null, error: null as Error | null, orders: [] as unknown[][], eqs: [] as unknown[][], selects: [] as unknown[] }))
vi.mock('../lib/supabase', () => {
  const query = {
    select: (_fields: string, options: unknown) => { db.selects.push(options); return query },
    eq: (...a: unknown[]) => { db.eqs.push(a); return query },
    order: (...a: unknown[]) => { db.orders.push(a); return query },
    range: async (from: number, to: number) => ({ data: db.error ? null : db.rows.slice(from, Math.min(to + 1, from + db.cap)), error: db.error, count: db.count ?? db.rows.length }),
  }
  return { supabase: { from: () => query } }
})
const row = (i: number): Row => ({ id: String(i), created_at: String(i).padStart(5, '0'), metadata: { recipient_name: `คน ${i}` } })

beforeEach(() => { Object.assign(db, { rows: [], cap: 1000, count: null, error: null, orders: [], eqs: [], selects: [] }) })

describe('listAllIssued', () => {
  it('reads past 1,000 rows, each once, newest first', async () => {
    db.rows = Array.from({ length: 2345 }, (_, i) => row(i))
    const got = await listAllIssued('i1')
    expect(got).toHaveLength(2345)
    expect(new Set(got.map((c) => c.id)).size).toBe(2345)
    expect(got[0]).toMatchObject({ id: '2344', recipient_name: 'คน 2344' })
    expect(db.orders.slice(0, 2)).toEqual([['created_at', { ascending: true }], ['id', { ascending: true }]])
  })
  it('asks for this institution only, with the exact total', async () => {
    db.rows = [row(1)]
    await listAllIssued('i1')
    expect(db.eqs).toEqual([['institution_id', 'i1']])
    expect(db.selects).toEqual([{ count: 'exact' }])
  })
  it('works when the server sends smaller pages than asked for', async () => {
    db.cap = 400
    db.rows = Array.from({ length: 900 }, (_, i) => row(i))
    expect(await listAllIssued('i1')).toHaveLength(900)
  })
  it('fails rather than returning an incomplete list', async () => {
    db.rows = [row(1)]
    db.count = 5
    await expect(listAllIssued('i1')).rejects.toThrow()
    db.error = new Error('down')
    await expect(listAllIssued('i1')).rejects.toThrow('down')
  })
  it('returns nothing for an institution without certificates, and an empty name for old metadata', async () => {
    expect(await listAllIssued('i1')).toEqual([])
    db.rows = [{ ...row(1), metadata: null }]
    expect((await listAllIssued('i1'))[0]!.recipient_name).toBe('')
  })
})
