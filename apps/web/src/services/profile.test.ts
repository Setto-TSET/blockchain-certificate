import { beforeEach, expect, it, vi } from 'vitest'
import { markDataChanged } from '../lib/freshness'
import { addShareSlug } from './profile'

const db = vi.hoisted(() => ({ calls: [] as unknown[][], result: { data: [] as { id: string }[] | null, error: null as { code: string } | null } }))
vi.mock('../lib/supabase', () => {
  const step = (name: string) => (...a: unknown[]) => { db.calls.push([name, ...a]); return query }
  const query = { update: step('update'), eq: step('eq'), is: step('is'), select: async () => db.result }
  return { supabase: { from: () => query } }
})
vi.mock('../lib/freshness', () => ({ markDataChanged: vi.fn() }))

beforeEach(() => { Object.assign(db, { calls: [], result: { data: [{ id: 'u1' }], error: null } }); vi.mocked(markDataChanged).mockClear() })

it('writes a share link only where there is none', async () => {
  expect(await addShareSlug('u1', 'abc123xyz0')).toEqual({ ok: true, data: undefined })
  expect(db.calls).toEqual([['update', { share_slug: 'abc123xyz0' }], ['eq', 'id', 'u1'], ['is', 'share_slug', null]])
  expect(markDataChanged).toHaveBeenCalled()
})

it('a link that exists already stays, and that is not a failure', async () => {
  db.result = { data: [], error: null }
  expect(await addShareSlug('u1', 'abc123xyz0')).toEqual({ ok: true, data: undefined })
})

it.each([['23505', 'conflict'], ['42501', 'internal_error']])('database error %s is %s', async (code, expected) => {
  db.result = { data: null, error: { code } }
  expect(await addShareSlug('u1', 'abc123xyz0')).toEqual({ ok: false, code: expected })
})
