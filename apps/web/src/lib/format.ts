// GLOSSARY.md §6: dates in Thai (B.E.), long values shortened in the middle.
export const thaiDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '—'

export const shortValue = (v: string, head = 6, tail = 4): string => (v.length > head + tail + 1 ? `${v.slice(0, head)}…${v.slice(-tail)}` : v)
