import { useEffect, type ReactNode } from 'react'

/**
 * A page's main buttons. On phones they stick to the bottom of the screen so a long form
 * never hides its save button (D-061 R3).
 * From md up they sit inline where the page puts them, or stay at the bottom too (`always`).
 */
export function StickyActions({ children, className = '', always = false }: { children: ReactNode; className?: string; always?: boolean }) {
  // Tab brings only the line with the caret of a text box into view, so the rest of the box would stay behind the buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Tab' && e.target instanceof HTMLTextAreaElement) e.target.scrollIntoView?.({ block: 'nearest' }) } // ?.: not in jsdom
    window.addEventListener('keyup', onKey)
    return () => window.removeEventListener('keyup', onKey)
  }, [])
  return (
    <div data-sticky-actions className={`sticky bottom-[var(--bar-h,0px)] z-20 flex flex-wrap items-center gap-3 border-t border-rule bg-paper py-3 print:hidden ${always ? '' : 'md:static md:border-0 md:bg-transparent md:p-0'} ${className}`}>
      {children}
    </div>
  )
}
