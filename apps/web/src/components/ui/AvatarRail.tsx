import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Img } from './Img'

export type AvatarRailItem = { key: string; to: string; name: string; image?: string | null; fallback: ReactNode }

/** Inner padding keeps the hover lift, block shadow and focus outline inside the scroll box. */
const RAIL = '-mx-4 flex snap-x gap-5 overflow-x-auto px-4 pt-2 pb-4 [scrollbar-width:thin] md:-mx-2 md:gap-8 md:px-2'
const CIRCLE = 'grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border border-ink bg-surface md:size-24'

/** Shoppe "Recently viewed" (D-064): a short row of round logos or photos, name underneath. No arrows or dots:
 * the list is short and scrolls with a finger, trackpad or Tab. */
export function AvatarRail({ label, items }: { label: string; items: AvatarRailItem[] }) {
  if (items.length === 0) return null
  return (
    <ul aria-label={label} className={RAIL}>
      {items.map((it) => (
        <li key={it.key} className="w-24 shrink-0 snap-start md:w-28">
          <Link to={it.to} className="group flex flex-col items-center gap-2 rounded-md text-center">
            <span className={`${CIRCLE} shadow-[0_4px_0_var(--ink)] transition-transform duration-150 ease-out group-hover:-translate-y-1`}>
              {it.image ? <Img src={it.image} alt="" width={96} height={96} className="size-full object-contain p-3" /> : it.fallback}
            </span>
            <span className="line-clamp-2 w-full px-1 font-medium leading-snug">{it.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Same shape while loading, so the section does not jump when the logos arrive. */
export function AvatarRailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul aria-busy="true" aria-label="กำลังโหลด" className={`skeleton ${RAIL} overflow-hidden`}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} aria-hidden="true" className="flex w-24 shrink-0 flex-col items-center gap-2 md:w-28">
          <div className="skel-block size-20 rounded-full md:size-24" />
          <div className="skel-block h-4 w-3/4 rounded-sm" />
        </li>
      ))}
    </ul>
  )
}
