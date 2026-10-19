import { MAX_UPLOAD_BYTES } from '../../services/portfolio'

export const MAX_SKILLS = 20

/** "ก, ข,, ก" → ["ก", "ข"]: trimmed, de-duplicated, each ≤ 50 chars, at most 20. */
export function parseSkills(text: string): string[] {
  const seen = new Set<string>()
  for (const raw of text.split(',')) {
    const s = raw.trim().slice(0, 50)
    if (s) seen.add(s)
  }
  return [...seen].slice(0, MAX_SKILLS)
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

const ALLOWED = /\.(pdf|png|jpe?g)$/i
/** Quick checks in the browser save a round trip; the API re-checks everything (it never trusts this). */
export function precheck(file: { size: number; name: string }): string | null {
  if (file.size === 0) return 'file_empty'
  if (file.size > MAX_UPLOAD_BYTES) return 'file_too_large'
  if (!ALLOWED.test(file.name)) return 'file_type_not_allowed'
  return null
}
