import { useEffect, useRef } from 'react'

/** After a button (`from`) went away with what it changed: its focus goes to the page heading. A person who moved on keeps their place. */
export function focusHeading(from?: Element | null) {
  const at = document.activeElement
  if (!at || at === document.body || at === from) document.getElementById('page-heading')?.focus()
}

/**
 * For a dialog (`open`) whose answer takes away the row that opened it. Call what this returns before closing: the focus then goes to the
 * page heading. In an effect of the page, so after the one in Dialog that closes it, because the browser gives the focus back to the row then.
 */
export function useHeadingAfter(open: boolean): () => void {
  const due = useRef(false)
  useEffect(() => {
    if (open || !due.current) return
    due.current = false
    document.getElementById('page-heading')?.focus()
  }, [open])
  return () => { due.current = true }
}

/** For a form whose buttons stay at the bottom (`data-sticky-actions`). Tab brings only the line with the caret of a text box
 *  into view, so the rest of the box would stay behind the buttons. */
export function useWholeTextarea() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Tab' && e.target instanceof HTMLTextAreaElement) e.target.scrollIntoView?.({ block: 'nearest' }) } // ?.: not in jsdom
    window.addEventListener('keyup', onKey)
    return () => window.removeEventListener('keyup', onKey)
  }, [])
}
