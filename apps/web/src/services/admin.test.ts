import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { anchorFile, getUser, institutionCounts, listInstitutionsForAdmin, listUsers, reviewFile, type UserFilter } from './admin'
import { callApi } from './api'

vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('./api', () => ({ callApi: vi.fn() }))

type Answer = { data?: unknown; count?: number | null; error?: { code: string } | null }
/** Every call of a query is written down; the query answers with the next of `answers`, the last one for ever. */
function db(...answers: Answer[]) {
  const calls: unknown[][] = []
  vi.mocked(supabase.from).mockImplementation(() => {
    const answer = { data: [], count: 0, error: null, ...(answers.length > 1 ? answers.shift() : answers[0]) }
    const query: object = new Proxy({}, {
      get: (_, name: string) => (name === 'then'
        ? (ok: (a: unknown) => unknown) => Promise.resolve(answer).then(ok)
        : (...args: unknown[]) => { calls.push([name, ...args]); return query }),
    })
    return query as ReturnType<typeof supabase.from>
  })
  return calls
}
const ask = (over: Partial<UserFilter> = {}) => listUsers({ search: '', role: '', status: '', page: 0, ...over })
const row = { id: 'u1', first_name: 'ก', last_name: 'ข', email: 'a@x.th' }
const CHECKED = ['in', 'role', ['learner', 'educator']]
const UNVERIFIED = ['is', 'verified_at', null]

beforeEach(() => vi.clearAllMocks())

describe('listUsers', () => {
  it.each([
    ['suspended', [['eq', 'is_active', false]]],
    ['verified', [['eq', 'is_active', true], ['not', 'verified_at', 'is', null]]],
    ['pending', [['eq', 'is_active', true], CHECKED, UNVERIFIED, ['is', 'verification_rejected_at', null]]],
    ['rejected', [['eq', 'is_active', true], CHECKED, UNVERIFIED, ['not', 'verification_rejected_at', 'is', null]]],
  ] as const)('filters %s by the rules of memberStatus', async (status, filters) => {
    const calls = db({})
    await ask({ status })
    expect(calls.filter(([n]) => ['eq', 'is', 'not', 'in'].includes(n as string))).toEqual([['is', 'deleted_at', null], ...filters])
  })

  it('wants every word, without the characters that mean something', async () => {
    const calls = db({ data: [row], count: 1 })
    expect((await ask({ search: 'ก% (ข)' })).rows[0].name).toBe('ก ข')
    expect(calls.filter(([n]) => n === 'or').map(([, f]) => f)).toEqual(['email.ilike.%ก%,first_name.ilike.%ก%,last_name.ilike.%ก%', 'email.ilike.%ข%,first_name.ilike.%ข%,last_name.ilike.%ข%'])
  })

  it('a page past the end (416, PGRST103) is the last page there is', async () => {
    const calls = db({ data: null, count: null, error: { code: 'PGRST103' } }, { data: [row], count: 26 }, { data: [row], count: 26 })
    expect(await ask({ page: 9 })).toMatchObject({ page: 1, total: 26 })
    expect(calls.filter(([n]) => n === 'range')).toEqual([['range', 225, 249], ['range', 0, 24], ['range', 25, 49]])
  })

  it('rows without a count are not a total of 0', async () => {
    db({ data: [row], count: null })
    await expect(ask()).rejects.toThrow('list incomplete')
    await expect(institutionCounts('i1')).rejects.toThrow('list incomplete')
  })
})

describe('getUser', () => {
  it('an id that is not an id is no account; another error is an error', async () => {
    db({ data: null, error: { code: '22P02' } })
    expect(await getUser('x')).toBeNull()
    db({ data: null, error: { code: '42501' } })
    await expect(getUser('u1')).rejects.toMatchObject({ code: '42501' })
  })
})

describe('listInstitutionsForAdmin', () => {
  it('leaves out the issuer of the platform itself', async () => {
    const calls = db({})
    await listInstitutionsForAdmin()
    expect(calls).toContainEqual(['eq', 'is_platform', false])
  })
})

describe('a document on its way to the blockchain', () => {
  const said = (status: string) => vi.mocked(callApi).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: { certificate_id: 'c1', status, tx_hash: null, cid: null, doc_hash: 'h' } } })

  // The API answers 200 with the state of the certificate, also while the chain has not taken it.
  it.each([['pending', 'chain_pending'], ['failed', 'anchor_failed']])('%s is not recorded', async (status, code) => {
    said(status)
    expect(await anchorFile('d1')).toEqual({ ok: false, code })
    expect(await reviewFile('d1', true)).toEqual({ ok: true, data: { id: 'd1', review_status: 'verified', anchor_error: code } })
  })

  it.each(['verified', 'unclaimed', 'revoked'])('%s is recorded', async (status) => {
    said(status)
    expect(await anchorFile('d1')).toMatchObject({ ok: true, data: { anchor: { status } } })
    expect(await reviewFile('d1', true)).toMatchObject({ ok: true, data: { anchor: { status } } })
  })
})
