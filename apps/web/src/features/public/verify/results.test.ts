import { expect, it } from 'vitest'
import type { VerifyResult } from '../../../services/verify'
import type { Outcome } from './pipeline'
import { headline, sealOf, sortViews, startsOpen, viewOf } from './results'

const chain = (status: VerifyResult['status']): VerifyResult => ({ status, chain: { issued_at: '2026-10-01T00:00:00Z', revoked: status === 'revoked', doc_hash: 'ab' }, certificate: null })
const file = (name: string, level: Outcome['level'], status: VerifyResult['status'] | null = 'verified'): Outcome =>
  ({ name, kind: 'pdf', level, chain: status && chain(status), image: null, text: null, reason: null, preview: null })

it('lists the most worrying files first and keeps the given order among equals', () => {
  const views = [
    file('ok', 'original'), file('same', 'content_match'), file('near', 'similar'), file('expired', 'original', 'expired'),
    file('unknown', 'no_compare'), file('missing', 'not_found', null), file('revoked', 'original', 'revoked'), file('forged', 'mismatch'), file('ok2', 'original'),
  ].map(viewOf)
  expect(sortViews(views).map((v) => v.name)).toEqual(['forged', 'revoked', 'missing', 'unknown', 'expired', 'near', 'same', 'ok', 'ok2'])
})

it('a forged copy of a revoked certificate stays on top and says both', () => {
  const views = sortViews([file('revoked', 'original', 'revoked'), file('both', 'mismatch', 'revoked')].map(viewOf))
  expect(views[0]!.name).toBe('both')
  expect(headline(views[0]!)).toBe('ถูกเพิกถอน · ไม่ตรงกับต้นฉบับ')
})

it('only the original gets the ✓ seal', () => {
  expect(sealOf(viewOf(file('a', 'original')))).toBe('verified')
  for (const level of ['content_match', 'similar', 'mismatch', 'no_compare'] as const) {
    const v = viewOf(file('a', level))
    expect(sealOf(v)).toBeNull()
    expect(headline(v)).not.toContain('ตรวจสอบแล้ว')
  }
})

it('a copy of an expired or revoked certificate carries that seal', () => {
  for (const level of ['content_match', 'similar', 'mismatch', 'no_compare'] as const) {
    expect(sealOf(viewOf(file('a', level, 'expired')))).toBe('expired')
    expect(sealOf(viewOf(file('a', level, 'revoked')))).toBe('revoked')
  }
})

it('opens every forged or revoked row, else only the first', () => {
  const bad = sortViews([file('ok', 'original'), file('r', 'original', 'revoked'), file('f', 'mismatch')].map(viewOf))
  expect(bad.map(startsOpen)).toEqual([true, true, false])
  const good = [file('ok', 'original'), file('ok2', 'original')].map(viewOf)
  expect(good.map(startsOpen)).toEqual([true, false])
})
