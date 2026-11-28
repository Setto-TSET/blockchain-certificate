/**
 * Quick client-side shape check for an email address: one "@", something before it, a dot inside the domain,
 * no whitespace. Linear time on purpose (Sonar S8786: no backtracking regex); the server validates for real.
 */
export function looksLikeEmail(raw: string): boolean {
  const v = raw.trim()
  if (v === '' || /\s/.test(v)) return false
  const at = v.indexOf('@')
  if (at < 1 || at !== v.lastIndexOf('@')) return false
  const domain = v.slice(at + 1)
  const dot = domain.lastIndexOf('.')
  return dot > 0 && dot < domain.length - 1
}
