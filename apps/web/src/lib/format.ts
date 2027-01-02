// GLOSSARY.md §6: dates in Thai (B.E.), long values shortened in the middle.
export const thaiDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '—'

/** GLOSSARY.md §6: `25 ต.ค. 2569 14:30 น.` */
export const thaiDateTime = (iso: string | null | undefined): string =>
  iso ? `${thaiDate(iso)} ${new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : '—'

export const shortValue = (v: string, head = 6, tail = 4): string => (v.length > head + tail + 1 ? `${v.slice(0, head)}…${v.slice(-tail)}` : v)

/** Local calendar date (the date input, the name of a downloaded file and the user's idea of "today"); toISOString would give the day in UTC. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** GLOSSARY.md §6: a time in a CSV, on the same clock as the page and in an order that sorts: `2026-08-24 14:30:00`. */
export const csvTime = (iso: string | null | undefined): string => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${todayIso(d)} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')}`
}
