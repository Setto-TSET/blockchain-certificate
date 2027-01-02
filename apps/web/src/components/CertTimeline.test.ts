import { describe, expect, it } from 'vitest'
import { timelineOf } from './CertTimeline'

const at = { created_at: '2026-10-25T03:42:00Z', issued_at: '2026-10-25T03:43:00Z' }

describe('timelineOf', () => {
  it('verified: uploaded, then on chain', () => {
    expect(timelineOf({ status: 'verified', ...at }).map((s) => s.at)).toEqual([at.created_at, at.issued_at])
  })
  it.each(['pending', 'failed'] as const)('%s never shows the attempt time as a finished record', (status) => {
    const last = timelineOf({ status, ...at }).at(-1)!
    expect(last.at).toBeUndefined()
    expect(last.mark).not.toBe('done')
  })
  it('revoked ends with the time and the reason', () => {
    const steps = timelineOf({ status: 'revoked', ...at, revoked_at: '2026-11-03T02:15:00Z', revoke_reason: 'ข้อมูลผิด' })
    expect(steps).toHaveLength(3)
    expect(steps[2]).toMatchObject({ title: 'ถูกเพิกถอน', at: '2026-11-03T02:15:00Z', note: 'เหตุผล: ข้อมูลผิด' })
  })
})
