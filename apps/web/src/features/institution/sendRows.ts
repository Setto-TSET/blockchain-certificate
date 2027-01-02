// The issuing loop of ออกเกียรติบัตร without any UI. No server queue: one issue-certificate call per person, in order, each with its own idempotency key.
import { issueCertificate, retryCertificate, type IssueInput } from '../../services/certificates'
import type { BatchRow, RowOutcome } from './batchCsv'

/** API: 20 issue calls/min/user (docs/api.md). A 429 waits out the window, then the same row is sent again. */
export const RATE_WAIT_SEC = 60
/** After a confirmed code, skip asking again for this long; useReauth itself decides when a new code is needed. */
export const FRESH_MS = 60_000
/** Errors that would fail every remaining row the same way: stop and say so instead of burning through the list. */
const HALT = new Set(['unauthorized', 'forbidden', 'account_suspended', 'profile_missing', 'otp_required', 'institution_not_ready'])
/**
 * Answers after which the certificate may exist anyway (the answer was lost, or someone else is finishing it): never call these a failure.
 * Sending the same idempotency key again is safe: the API returns the existing certificate instead of making a second one.
 */
const UNKNOWN = new Set(['network_error', 'internal_error', 'not_retryable'])

export type Step = { kind: 'done'; out: RowOutcome } | { kind: 'again'; code: 'rate_limited' | 'reauth_required' } | { kind: 'halt'; code: string }
export type SendEnd = { kind: 'done' } | { kind: 'paused'; code: string | null }
export type SendDeps = {
  ensure: () => Promise<boolean>
  stopped: () => boolean
  onRow: (id: string, outcome: RowOutcome) => void
  /** Seconds left before the next try; 0 when the wait is over. */
  onWait: (seconds: number) => void
  /** When identity has to be confirmed again. Shared between runs of one page. */
  fresh: { until: number }
  sleep?: (ms: number) => Promise<void>
}

const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) })

function notDone(code: string, certId?: string): Step {
  const status = code === 'chain_pending' ? 'pending' : UNKNOWN.has(code) ? 'unknown' : 'failed'
  return { kind: 'done', out: { status, code, certId } }
}

/** One row: issue (same key on every attempt). A replayed key whose certificate failed on chain goes to retry-chain-tx. */
export async function issueOne(input: IssueInput, file?: File): Promise<Step> {
  let certId: string | undefined
  try {
    const r = await issueCertificate(input, file)
    if (!r.ok) {
      if (r.code === 'rate_limited' || r.code === 'reauth_required') return { kind: 'again', code: r.code }
      if (HALT.has(r.code)) return { kind: 'halt', code: r.code }
      return notDone(r.code)
    }
    let res = r.data
    certId = res.id
    if (res.status === 'failed') {
      const again = await retryCertificate(res.id)
      if (!again.ok) {
        if (again.code === 'rate_limited' || again.code === 'reauth_required') return { kind: 'again', code: again.code }
        return notDone(again.code, res.id)
      }
      res = again.data
    }
    const { id, status } = res
    if (status === 'failed') return { kind: 'done', out: { status: 'failed', code: 'issue_failed', certId: id } }
    return { kind: 'done', out: { status: status === 'pending' ? 'pending' : 'success', certId: id } }
  } catch {
    return notDone('internal_error', certId)
  }
}

export async function sendRows(rows: BatchRow[], send: (row: BatchRow) => Promise<Step>, deps: SendDeps): Promise<SendEnd> {
  const { ensure, stopped, onRow, onWait, fresh, sleep = wait } = deps
  for (const r of rows) onRow(r.id, { status: 'waiting' })
  for (const r of rows) {
    let confirmedAgain = false
    for (;;) {
      if (stopped()) return { kind: 'paused', code: null }
      if (Date.now() > fresh.until) {
        // The emailed-code window (5 min on the API) runs out on long runs: ask again, then carry on from this row.
        if (!(await ensure())) return { kind: 'paused', code: 'reauth_required' }
        fresh.until = Date.now() + FRESH_MS
        // Stopped, or the page was left, while identity was being confirmed: send nothing.
        if (stopped()) return { kind: 'paused', code: null }
      }
      onRow(r.id, { status: 'running' })
      const step = await send(r)
      if (step.kind === 'done') {
        onRow(r.id, step.out)
        // No connection: the rest would only pile up as unknown.
        if (step.out.status === 'unknown' && step.out.code === 'network_error') return { kind: 'paused', code: 'network_error' }
        break
      }
      onRow(r.id, { status: 'waiting' })
      if (step.kind === 'halt') return { kind: 'paused', code: step.code }
      if (step.code === 'reauth_required') {
        if (confirmedAgain) return { kind: 'paused', code: 'reauth_required' }
        confirmedAgain = true
        fresh.until = 0
        continue
      }
      for (let s = RATE_WAIT_SEC; s > 0; s--) {
        if (stopped()) return { kind: 'paused', code: null }
        onWait(s)
        await sleep(1000)
      }
      onWait(0)
    }
  }
  return { kind: 'done' }
}
