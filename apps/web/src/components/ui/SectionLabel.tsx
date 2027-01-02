import type { ElementType, ReactNode } from 'react'
import { KeepWords } from './KeepWords'

/**
 * Heading label: the heading itself sits on a brand (or grey/dark) slab with 7px corners.
 * It IS the heading (h1/h2/h3), never a kicker above one. Only the page title (h1) gets the slab by default, so the
 * highlight keeps its weight; section headings are plain unless a tone is passed (design audit, D-061).
 */
const TONE = {
  brand: 'bg-brand text-ink',
  grey: 'bg-surface-sunk text-ink',
  dark: 'bg-primary text-on-primary',
  plain: '!px-0 font-semibold',
} as const

export function SectionLabel({
  as: Tag = 'h2', tone = Tag === 'h1' ? 'brand' : 'plain', className = '', id, tabIndex, children,
}: { as?: ElementType; tone?: keyof typeof TONE; className?: string; id?: string; tabIndex?: number; children: ReactNode }) {
  return (
    <Tag id={id} tabIndex={tabIndex} className={`w-fit max-w-full rounded-sm px-2 box-decoration-clone ${TONE[tone]} ${className}`}>
      <KeepWords>{children}</KeepWords>
    </Tag>
  )
}
