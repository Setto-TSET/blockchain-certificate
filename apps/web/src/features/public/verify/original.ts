import { DEMO, DEMO_CID, DEMO_ORIGINAL_URL } from '../../../lib/demo'
import { sha256Hex } from './hash'

/**
 * Fetches the original certificate PDF from IPFS (D-035) and accepts it only if its SHA-256 equals the hash on
 * chain, so a wrong or tampered gateway response can never become the reference a copy is compared with.
 */
// The configured gateway first, then a public one as a fallback (any gateway is safe: the hash is checked).
// Each origin must also be in connect-src of the CSP in vercel.json.
const GATEWAYS = [...new Set([import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs', 'https://ipfs.io/ipfs'])]
const MAX_BYTES = 10 * 1024 * 1024
const TIMEOUT_MS = 20_000

export type OriginalError = 'original_unavailable' | 'original_mismatch'

async function get(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.length > MAX_BYTES ? null : bytes
  } catch {
    return null
  }
}

export async function fetchOriginal(cid: string, docHash: string): Promise<{ ok: true; bytes: Uint8Array; url: string } | { ok: false; code: OriginalError }> {
  const urls = DEMO && cid === DEMO_CID ? [DEMO_ORIGINAL_URL] : GATEWAYS.map((g) => `${g}/${encodeURIComponent(cid)}`)
  let got = false
  for (const url of urls) {
    const bytes = await get(url)
    if (!bytes) continue
    got = true
    if ((await sha256Hex(bytes)) === docHash.toLowerCase()) return { ok: true, bytes, url }
  }
  return { ok: false, code: got ? 'original_mismatch' : 'original_unavailable' }
}
