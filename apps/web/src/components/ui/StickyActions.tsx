import type { ReactNode } from 'react'

/**
 * A page's main buttons. On phones they stick to the bottom of the screen so a long form
 * never hides its save button (D-061 R3).
 * From md up they sit inline where the page puts them.
 */
export function StickyActions({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sticky bottom-[var(--bar-h,0px)] z-20 flex flex-wrap items-center gap-3 border-t border-rule bg-paper py-3 md:static md:border-0 md:bg-transparent md:p-0 print:hidden ${className}`}>
      {children}
    </div>
  )
}
