import type { CertStatus, IssuedCert } from '../../services/certificates'

export type Album = { name: string; certs: IssuedCert[]; latest: string | null; note: { status: CertStatus; count: number } | null }

/** One activity = one name after trimming and joining spaces. Different spellings stay apart. */
export const activityKey = (name: string): string => name.trim().replace(/\s+/g, ' ')

/** What an album points out: only the first of these that it has. */
const NOTES: CertStatus[] = ['failed', 'pending', 'unclaimed', 'revoked']

export function filterCerts(certs: IssuedCert[], { q, status }: { q: string; status: string }): IssuedCert[] {
  const needle = activityKey(q).toLowerCase()
  return certs.filter((c) => (!status || c.status === status)
    && (!needle || activityKey(c.activity_name).toLowerCase().includes(needle) || activityKey(c.recipient_name).toLowerCase().includes(needle)))
}

export function albumsOf(certs: IssuedCert[]): Album[] {
  const groups = new Map<string, IssuedCert[]>()
  for (const c of certs) {
    const key = activityKey(c.activity_name)
    const group = groups.get(key)
    if (group) group.push(c); else groups.set(key, [c])
  }
  return [...groups].map(([name, list]): Album => {
    const status = NOTES.find((s) => list.some((c) => c.status === s))
    return {
      name, certs: list,
      latest: list.reduce<string | null>((max, c) => (c.created_at && (!max || c.created_at > max) ? c.created_at : max), null),
      note: status ? { status, count: list.filter((c) => c.status === status).length } : null,
    }
  }).sort((a, b) => (b.latest ?? '').localeCompare(a.latest ?? ''))
}

/** Cover colour (--album-1..4) from the name, so an activity keeps its colour. It carries no meaning and may repeat. */
export function coverOf(name: string): 1 | 2 | 3 | 4 {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return ((h % 4) + 1) as 1 | 2 | 3 | 4
}
