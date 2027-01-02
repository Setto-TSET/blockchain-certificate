import { DEMO, DEMO_ORIGINAL_URL } from '../../../lib/demo'
import { callPublicApiBlob } from '../../../services/api'
import { sha256Hex } from './hash'

const TIMEOUT_MS = 20_000

export type OriginalError = 'original_unavailable' | 'original_mismatch'

/**
 * Fetches the original certificate from our API (D-098) and accepts it only if its SHA-256 equals the hash on
 * chain, so a wrong or changed file can never become the reference a copy is compared with (D-035).
 */
export async function fetchOriginal(ticket: string, docHash: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; code: OriginalError }> {
  try {
    const r = DEMO
      ? { ok: true as const, data: await (await fetch(DEMO_ORIGINAL_URL)).blob() }
      : await callPublicApiBlob('original-file', { doc_hash: docHash, ticket }, AbortSignal.timeout(TIMEOUT_MS))
    if (!r.ok) return { ok: false, code: 'original_unavailable' }
    const bytes = new Uint8Array(await r.data.arrayBuffer())
    return (await sha256Hex(bytes)) === docHash.toLowerCase() ? { ok: true, bytes } : { ok: false, code: 'original_mismatch' }
  } catch {
    return { ok: false, code: 'original_unavailable' }
  }
}
