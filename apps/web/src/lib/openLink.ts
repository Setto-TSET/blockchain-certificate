import type { Result } from '../features/auth/session'

/** Opens the tab at once, so that pop-up blockers allow it, then points it at the short-lived link. */
export async function openLink(link: () => Promise<Result<string>>): Promise<Result> {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  const r = await link()
  if (r.ok && tab) { tab.location.href = r.data; return { ok: true, data: undefined } }
  tab?.close()
  return r.ok ? { ok: false, code: 'internal_error' } : r
}
