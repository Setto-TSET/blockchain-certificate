import { COPY_LEVEL, SEAL_STATUS, type CopyLevel, type SealStatus } from '../../../lib/labels'
import type { VerifyResult } from '../../../services/verify'
import type { Outcome } from './pipeline'

/** One answer to show. `copy` is set only for a file that is not the original, which never gets the ✓ seal (D-035). */
export type View = { name: string | null; result: VerifyResult; copy: Outcome | null }

export function viewOf(o: Outcome): View {
  if (!o.chain || o.level === 'not_found') return { name: o.name, result: { status: 'unverified', chain: null, certificate: null }, copy: null }
  return { name: o.name, result: o.chain, copy: o.level === 'original' ? null : o }
}

/** The seal to show, or null for a copy of a certificate that is still valid: it shows its level instead. */
export function sealOf({ result, copy }: View): SealStatus | null {
  return copy && result.status !== 'revoked' && result.status !== 'expired' ? null : result.status
}

export function levelLabel(copy: Outcome): string {
  const score = copy.level === 'similar' && copy.image ? ` ${Math.round(copy.image.score * 100)}%` : ''
  return COPY_LEVEL[copy.level as CopyLevel].label + score
}

/** The answer in a few words. The chain's bad news comes first, then how the copy compares. */
export function headline(v: View): string {
  const seal = sealOf(v)
  return [seal && SEAL_STATUS[seal].label, v.copy && levelLabel(v.copy)].filter(Boolean).join(' · ')
}

/** Most worrying first. A forged copy outranks everything, even when its certificate is also revoked. */
function rank(v: View): number {
  if (v.copy?.level === 'mismatch') return 0
  if (v.result.status === 'revoked') return 1
  if (v.result.status === 'unverified') return 2
  if (v.copy?.level === 'no_compare') return v.result.status === 'expired' ? 4 : 3
  if (v.result.status === 'expired') return 4
  return v.copy ? (v.copy.level === 'similar' ? 5 : 6) : 7
}

/** Array#sort keeps the order of equals, so files of the same kind stay in the order they were given. */
export const sortViews = (views: View[]): View[] => [...views].sort((a, b) => rank(a) - rank(b))

/** Which rows of a sorted list start open: every forged or revoked one, else the first. */
export const startsOpen = (v: View, index: number): boolean => index === 0 || rank(v) <= 1
