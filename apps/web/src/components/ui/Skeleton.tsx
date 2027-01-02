import type { ReactNode } from 'react'
import { useHandOver } from '../../lib/motion'

/**
 * Loading placeholders shaped like the real cards (web-quality #1): same aspect, title and meta lines, same grid.
 * Invisible for the first 200 ms (.skeleton) so a fast load never flashes them. What replaces one fades in (useHandOver).
 */
export function Placeholder({ label = 'กำลังโหลด', className, children }: { label?: string; className: string; children?: ReactNode }) {
  const ref = useHandOver<HTMLDivElement>()
  return <div ref={ref} aria-busy="true" aria-label={label} className={`skeleton ${className}`}>{children}</div>
}

/** One block of the height of what is coming. */
export const SkeletonBlock = ({ className }: { className: string }) => <Placeholder className={`skel-block w-full rounded-lg ${className}`} />

/** Rows of a table or list while it loads (same delay rule as the cards). */
export function SkeletonRows({ rows = 5, label = 'กำลังโหลด' }: { rows?: number; label?: string }) {
  return (
    <Placeholder label={label} className="flex flex-col overflow-hidden rounded-lg bg-paper shadow-card">
      <div aria-hidden="true" className="skel-block h-12 w-full rounded-none" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex items-center gap-4 border-t border-rule p-4">
          <div className="skel-block h-4 w-1/3 rounded-sm" />
          <div className="skel-block h-4 w-1/4 rounded-sm" />
          <div className="skel-block ml-auto h-4 w-16 rounded-sm" />
        </div>
      ))}
    </Placeholder>
  )
}

/** A public profile (D-067): avatar (round) or logo (square) beside the name and chips, then the cards or the details block below. */
export function SkeletonProfile({ logo = false }: { logo?: boolean }) {
  return (
    <Placeholder className="flex flex-col gap-10">
      <div aria-hidden="true" className="flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
        <div className={`skel-block shrink-0 ${logo ? 'size-40 rounded-lg md:size-56' : 'size-28 rounded-full md:size-36'}`} />
        <div className="flex w-full flex-col gap-3">
          <div className="skel-block h-12 w-72 max-w-full rounded-sm" />
          <div className="skel-block h-5 w-48 max-w-full rounded-sm" />
          {!logo && <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="skel-block h-9 w-24 rounded-full" />)}</div>}
        </div>
      </div>
      {logo
        ? <div aria-hidden="true" className="skel-block h-48 w-full rounded-lg" />
        : (
          <div aria-hidden="true" className="flex flex-col gap-4">
            <div className="skel-block h-7 w-32 rounded-sm" />
            {/* Certificate cards are text only (title, issuer, date, link), so the blocks are short, two to a row. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[0, 1].map((i) => <div key={i} className="skel-block h-44 w-full rounded-lg" />)}
            </div>
          </div>
        )}
    </Placeholder>
  )
}

/** A dashboard (D-067): page title, then the four number tiles and a list, as the real page lays them out. */
export function SkeletonDashboard() {
  return (
    <Placeholder className="flex flex-col gap-8">
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="skel-block h-12 w-56 max-w-full rounded-sm" />
        <div className="skel-block h-5 w-80 max-w-full rounded-sm" />
      </div>
      <div aria-hidden="true" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skel-block h-36 w-full rounded-lg" />)}</div>
      <div aria-hidden="true" className="skel-block h-48 w-full rounded-lg" />
    </Placeholder>
  )
}

/** A form page (D-067): title, then labelled fields — the inputs keep their real 48px height so nothing shifts. */
export function SkeletonForm({ fields = 6 }: { fields?: number }) {
  return (
    <Placeholder className="flex flex-col gap-6">
      <div aria-hidden="true" className="skel-block h-12 w-56 max-w-full rounded-sm" />
      <div aria-hidden="true" className="grid grid-cols-1 gap-5 rounded-lg bg-paper p-6 shadow-card md:grid-cols-2 md:p-8">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="skel-block h-4 w-24 rounded-sm" />
            <div className="skel-block h-12 w-full rounded-md" />
          </div>
        ))}
      </div>
    </Placeholder>
  )
}

/** A whole page whose data has not arrived: title, one line, then a block — the page header does not jump in. */
export function SkeletonPage({ label = 'กำลังโหลด' }: { label?: string }) {
  return (
    <Placeholder label={label} className="flex flex-col gap-4">
      <div aria-hidden="true" className="skel-block h-12 w-64 max-w-full rounded-sm" />
      <div aria-hidden="true" className="skel-block h-5 w-96 max-w-full rounded-sm" />
      <div aria-hidden="true" className="skel-block mt-2 h-64 w-full rounded-lg" />
    </Placeholder>
  )
}

export function SkeletonCards({ count = 4, aspect = 'aspect-[4/5]', lines = 2, gridClass, framed = false }: {
  count?: number; aspect?: string; lines?: 1 | 2; gridClass: string; framed?: boolean
}) {
  const ref = useHandOver<HTMLUListElement>()
  return (
    <ul ref={ref} aria-busy="true" aria-label="กำลังโหลด" className={`skeleton ${gridClass}`}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} aria-hidden="true" className={`flex flex-col gap-2 ${framed ? 'rounded-lg bg-paper p-3 shadow-card' : ''}`}>
          <div className={`skel-block ${aspect} w-full rounded-md`} />
          <div className="skel-block h-4 w-3/4 rounded-sm" />
          {lines === 2 && <div className="skel-block h-4 w-1/2 rounded-sm" />}
        </li>
      ))}
    </ul>
  )
}
