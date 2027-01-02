import { DEMO, demo } from '../lib/demo'
import type { SealStatus } from '../lib/labels'
import type { Result } from '../features/auth/session'
import { callPublicApi, callPublicApiForm } from './api'

export const MAX_VERIFY_BYTES = 4 * 1024 * 1024 // apps/api verify.ts MAX_VERIFY_FILE (Vercel body limit)

// Shape of POST /api/verify-certificate (docs/api.md). The chain decides the status; `certificate` is null
// when the database copy does not match the chain. Codes (tx hash, ids, wallet) are not in it: only a share link shows them (D-081).
export type VerifyCertificate = {
  activity_name: string; recipient_name: string | null
  institution: { name: string; logo_url: string | null }; issued_by_name: string | null
  issued_at: string | null; expires_at: string | null
  /** Opens the original for half an hour (original-file); null when it may not be shown. */
  original_ticket: string | null
}
export type VerifyResult = {
  status: SealStatus
  chain: { issued_at: string; revoked: boolean; doc_hash: string } | null
  certificate: VerifyCertificate | null
}
export type VerifyBatchResult = { hashes: VerifyResult[]; ids: VerifyResult[] }
export type VerifyQuery = { id: string } | { cert_uid: string } | { file: File }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CERT_UID = /^0x[0-9a-f]{64}$/i

/** What a person types in the code box: the link id (uuid) printed under the QR, or the on-chain code (0x + 64 hex). */
export function parseCode(raw: string): { id: string } | { cert_uid: string } | null {
  const v = raw.trim()
  if (UUID.test(v)) return { id: v.toLowerCase() }
  if (CERT_UID.test(v)) return { cert_uid: v.toLowerCase() }
  // A pasted verify link: take the id from the end of the path.
  const fromLink = v.match(/\/verify\/([0-9a-f-]{36})\/?$/i)?.[1]
  return fromLink && UUID.test(fromLink) ? { id: fromLink.toLowerCase() } : null
}

export function verifyCertificate(q: VerifyQuery, turnstile: string): Promise<Result<VerifyResult>> {
  if (DEMO) return demo.verify(q)
  if ('file' in q) {
    const form = new FormData()
    form.set('file', q.file)
    form.set('turnstile', turnstile)
    return callPublicApiForm('verify-certificate', form)
  }
  return callPublicApi('verify-certificate', { ...q, turnstile })
}

/**
 * Files checked in the browser (D-035): their SHA-256 hashes, plus the ids read from QR codes of files whose
 * hash is not on chain. One request (one Turnstile token) for everything dropped on /verify.
 */
export function verifyBatch(b: { doc_hashes: string[]; ids: string[] }, turnstile: string): Promise<Result<VerifyBatchResult>> {
  if (DEMO) return demo.verifyBatch(b)
  return callPublicApi('verify-certificate', { ...b, turnstile })
}
