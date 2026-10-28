import type { VerifyResult } from '../../../services/verify'
import type { ImageCompare } from './image'
import type { TextCompare } from './text'

/**
 * How close a file is to the certificate it claims to be (D-035, GLOSSARY). Only `original` (same bytes as the
 * hash on chain) may carry the ✅ seal; the others say how the copy compares and always show the original.
 */
export type Level = 'original' | 'content_match' | 'similar' | 'mismatch' | 'no_compare' | 'not_found'

export const SIMILAR_MIN = 0.8
export const CONTENT_MATCH_MIN = 0.95

export type Evidence = {
  /** Answer for the file's own hash. */
  byHash: VerifyResult | null
  /** Answer for the id read from the file's QR code or printed text, when the hash was not on chain. */
  byId: VerifyResult | null
  /** Null when the original could not be fetched, checked against the chain, or lined up with the copy. */
  image: ImageCompare | null
  /** Only for PDF copies. */
  text: TextCompare | null
}

export function decide(e: Evidence): Level {
  if (e.byHash && e.byHash.status !== 'unverified') return 'original'
  if (!e.byId || e.byId.status === 'unverified') return 'not_found'
  if (!e.image) return 'no_compare'
  const fieldsOk = e.image.regions.every((r) => r.ok)
  // Text is exact evidence: a PDF whose text differs is a different document whatever the pixels say.
  if (e.text && !e.text.equal) return 'mismatch'
  if (!fieldsOk || e.image.score < SIMILAR_MIN) return 'mismatch'
  if (e.text?.equal && e.image.score >= CONTENT_MATCH_MIN) return 'content_match'
  return 'similar'
}

/** The chain answer to show next to the level: the copy's own when it is the original, else the one it points at. */
export function chainAnswer(e: Evidence): VerifyResult | null {
  return e.byHash && e.byHash.status !== 'unverified' ? e.byHash : e.byId
}
