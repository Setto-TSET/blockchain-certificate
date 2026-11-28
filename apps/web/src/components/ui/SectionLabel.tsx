import type { ElementType, ReactNode } from 'react'

/**
 * Positivus heading label: the heading itself sits on a lime (or grey/dark) slab with 7px corners.
 * It IS the heading (h1/h2/h3), never a kicker above one.
 */
const TONE = {
  brand: 'bg-brand text-ink',
  grey: 'bg-surface text-ink',
  dark: 'bg-ink text-on-dark',
} as const

export function SectionLabel({
  as: Tag = 'h2', tone = 'brand', className = '', id, children,
}: { as?: ElementType; tone?: keyof typeof TONE; className?: string; id?: string; children: ReactNode }) {
  return (
    <Tag id={id} className={`w-fit max-w-full rounded-sm px-2 leading-[1.35] box-decoration-clone ${TONE[tone]} ${className}`}>
      {children}
    </Tag>
  )
}
