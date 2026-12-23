import { beforeEach, describe, expect, it, vi } from 'vitest'
import { issueCertificate, retryCertificate, type IssueInput } from '../../services/certificates'
import type { BatchRow, RowOutcome } from './batchCsv'
import { issueOne, RATE_WAIT_SEC, sendRows, type Step } from './sendRows'

vi.mock('../../services/certificates', () => ({ issueCertificate: vi.fn(), retryCertificate: vi.fn(), CERT_TEMPLATES: ['classic'] }))
const rows = ['a', 'b', 'c'].map((id, i): BatchRow => ({ id, row: i + 1, recipient_name: id, student_email: `${id}@x.th`, activity_name: 'ก', description: '', category: 'activity', expires_at: '' }))
const ok: Step = { kind: 'done', out: { status: 'success', certId: 'x' } }

function setup(steps: Step[], over: Partial<Parameters<typeof sendRows>[2]> = {}) {
  const sent: string[] = []
  const out: Record<string, RowOutcome> = {}
  const waits: number[] = []
  const send = async (r: BatchRow) => { sent.push(r.id); return steps.shift() ?? ok }
  const deps = {
    ensure: vi.fn(async () => true), stopped: () => false, fresh: { until: Infinity },
    onRow: (id: string, o: RowOutcome) => { out[id] = o }, onWait: (s: number) => { waits.push(s) }, sleep: async () => {}, ...over,
  }
  return { run: () => sendRows(rows, send, deps), sent, out, waits, deps }
}
const status = (out: Record<string, RowOutcome>) => rows.map((r) => out[r.id]?.status)

describe('sendRows', () => {
  it('sends each person once, in order, and carries on after a failure', async () => {
    const t = setup([ok, { kind: 'done', out: { status: 'failed', code: 'issue_failed' } }, ok])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.sent).toEqual(['a', 'b', 'c'])
    expect(status(t.out)).toEqual(['success', 'failed', 'success'])
  })
  it('waits out the rate limit, then sends the same person again', async () => {
    const t = setup([ok, { kind: 'again', code: 'rate_limited' }])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.sent).toEqual(['a', 'b', 'b', 'c'])
    expect(t.waits).toHaveLength(RATE_WAIT_SEC + 1)
    expect(t.waits.at(-1)).toBe(0)
  })
  it('asks who you are again when the confirmation ran out, once per person', async () => {
    const t = setup([ok, { kind: 'again', code: 'reauth_required' }])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.deps.ensure).toHaveBeenCalledTimes(1)
    expect(t.sent).toEqual(['a', 'b', 'b', 'c'])
    const again: Step = { kind: 'again', code: 'reauth_required' }
    expect(await setup([again, again]).run()).toEqual({ kind: 'paused', code: 'reauth_required' })
  })
  it('sends nothing when the confirmation is refused', async () => {
    const t = setup([], { fresh: { until: 0 }, ensure: vi.fn(async () => false) })
    expect(await t.run()).toEqual({ kind: 'paused', code: 'reauth_required' })
    expect(t.sent).toEqual([])
  })
  it('stops after the current person, also while waiting', async () => {
    let n = 0
    const t = setup([], { stopped: () => n++ > 0 })
    expect(await t.run()).toEqual({ kind: 'paused', code: null })
    expect(t.sent).toEqual(['a'])
    let waited = false
    const w = setup([{ kind: 'again', code: 'rate_limited' }], { stopped: () => waited, onWait: () => { waited = true } })
    expect(await w.run()).toEqual({ kind: 'paused', code: null })
    expect(w.sent).toEqual(['a'])
  })
  it('sends nothing more when stopped while identity is being confirmed', async () => {
    let stop = false
    const t = setup([], { fresh: { until: 0 }, stopped: () => stop, ensure: vi.fn(async () => { stop = true; return true }) })
    expect(await t.run()).toEqual({ kind: 'paused', code: null })
    expect(t.sent).toEqual([])
  })
  it('pauses at the first lost connection, leaving that one unknown and the rest unsent', async () => {
    const t = setup([ok, { kind: 'done', out: { status: 'unknown', code: 'network_error' } }])
    expect(await t.run()).toEqual({ kind: 'paused', code: 'network_error' })
    expect(t.sent).toEqual(['a', 'b'])
    expect(status(t.out)).toEqual(['success', 'unknown', 'waiting'])
  })
  it('stops on an error everyone would get, leaving that person waiting', async () => {
    const t = setup([ok, { kind: 'halt', code: 'forbidden' }])
    expect(await t.run()).toEqual({ kind: 'paused', code: 'forbidden' })
    expect(status(t.out)).toEqual(['success', 'waiting', 'waiting'])
  })
})

describe('issueOne', () => {
  const input = { idempotency_key: 'k' } as IssueInput
  const answer = (s: 'verified' | 'pending' | 'failed') => ({ ok: true as const, data: { id: 'c', cert_uid: '0x', status: s, tx_hash: null, cid: null } })
  beforeEach(() => { vi.clearAllMocks() })
  it.each([
    ['rate_limited', { kind: 'again', code: 'rate_limited' }],
    ['forbidden', { kind: 'halt', code: 'forbidden' }],
    ['chain_pending', { kind: 'done', out: { status: 'pending', code: 'chain_pending' } }],
    ['file_changed', { kind: 'done', out: { status: 'failed', code: 'file_changed' } }],
  ])('%s', async (code, step) => {
    vi.mocked(issueCertificate).mockResolvedValue({ ok: false, code })
    expect(await issueOne(input)).toEqual(step)
  })
  it('a repeated key whose certificate failed on chain goes to retry, not to a second certificate', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(answer('failed'))
    vi.mocked(retryCertificate).mockResolvedValue(answer('verified'))
    expect(await issueOne(input)).toEqual({ kind: 'done', out: { status: 'success', certId: 'c' } })
    expect(retryCertificate).toHaveBeenCalledWith('c')
  })
  it.each(['network_error', 'internal_error'])('%s may have reached the blockchain: unknown, not failed', async (code) => {
    vi.mocked(issueCertificate).mockResolvedValue({ ok: false, code })
    expect(await issueOne(input)).toEqual({ kind: 'done', out: { status: 'unknown', code } })
  })
  it('a request that throws is unknown too', async () => {
    vi.mocked(issueCertificate).mockRejectedValue(new Error('boom'))
    expect(await issueOne(input)).toEqual({ kind: 'done', out: { status: 'unknown', code: 'internal_error' } })
  })
  it.each([
    ['network_error', 'unknown'], ['internal_error', 'unknown'], ['not_retryable', 'unknown'], ['chain_pending', 'pending'], ['issue_failed', 'failed'],
  ])('retry answered %s is %s', async (code, status) => {
    vi.mocked(issueCertificate).mockResolvedValue(answer('failed'))
    vi.mocked(retryCertificate).mockResolvedValue({ ok: false, code })
    expect(await issueOne(input)).toEqual({ kind: 'done', out: { status, code, certId: 'c' } })
  })
  it('passes the uploaded file on', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(answer('verified'))
    const file = new File(['x'], 'a.pdf')
    await issueOne(input, file)
    expect(issueCertificate).toHaveBeenCalledWith(input, file)
  })
})
