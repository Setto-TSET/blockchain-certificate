/**
 * Loading placeholders shaped like the real cards (web-quality #1): same aspect, title and meta lines, same grid.
 * Invisible for the first 200 ms (.skeleton) so a fast load never flashes them.
 */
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
