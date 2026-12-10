/**
 * Loading placeholders shaped like the real cards (web-quality #1): same aspect, title and meta lines, same grid.
 * Invisible for the first 200 ms (.skeleton) so a fast load never flashes them.
 */
/** Rows of a table or list while it loads (same delay rule as the cards). */
export function SkeletonRows({ rows = 5, label = 'กำลังโหลด' }: { rows?: number; label?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="skeleton flex flex-col overflow-hidden rounded-lg bg-paper shadow-card">
      <div aria-hidden="true" className="skel-block h-12 w-full rounded-none" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex items-center gap-4 border-t border-ink p-4">
          <div className="skel-block h-4 w-1/3 rounded-sm" />
          <div className="skel-block h-4 w-1/4 rounded-sm" />
          <div className="skel-block ml-auto h-4 w-16 rounded-sm" />
        </div>
      ))}
    </div>
  )
}

/** A whole page whose data has not arrived: title, one line, then a block — the page header does not jump in. */
export function SkeletonPage() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลด" className="skeleton flex flex-col gap-4">
      <div aria-hidden="true" className="skel-block h-12 w-64 max-w-full rounded-sm" />
      <div aria-hidden="true" className="skel-block h-5 w-96 max-w-full rounded-sm" />
      <div aria-hidden="true" className="skel-block mt-2 h-64 w-full rounded-lg" />
    </div>
  )
}

export function SkeletonCards({ count = 4, aspect = 'aspect-[4/5]', lines = 2, gridClass, framed = false }: {
  count?: number; aspect?: string; lines?: 1 | 2; gridClass: string; framed?: boolean
}) {
  return (
    <ul aria-busy="true" aria-label="กำลังโหลด" className={`skeleton ${gridClass}`}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} aria-hidden="true" className={`flex flex-col gap-2 ${framed ? 'rounded-lg bg-surface p-3 shadow-card' : ''}`}>
          <div className={`skel-block ${aspect} w-full rounded-md`} />
          <div className="skel-block h-4 w-3/4 rounded-sm" />
          {lines === 2 && <div className="skel-block h-4 w-1/2 rounded-sm" />}
        </li>
      ))}
    </ul>
  )
}
