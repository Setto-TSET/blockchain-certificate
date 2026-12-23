// GLOSSARY.md §6: dates in Thai (B.E.), long values shortened in the middle.
export const thaiDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '—'

/** GLOSSARY.md §6: `25 ต.ค. 2569 14:30 น.` */
export const thaiDateTime = (iso: string | null | undefined): string =>
  iso ? `${thaiDate(iso)} ${new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : '—'

export const shortValue = (v: string, head = 6, tail = 4): string => (v.length > head + tail + 1 ? `${v.slice(0, head)}…${v.slice(-tail)}` : v)
