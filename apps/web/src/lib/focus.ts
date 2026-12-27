import { useEffect, useRef } from 'react'

/** After a button (`from`) went away with what it changed: its focus goes to the page heading. A person who moved on keeps their place. */
export function focusHeading(from?: Element | null) {
  const at = document.activeElement
  if (!at || at === document.body || at === from) document.getElementById('page-heading')?.focus()
}

/**
 * For a list with a panel (`openId`). When the panel has closed, or the row it was opened from has since left the list (`rows`, undefined
 * while not read), a focus that was lost goes to the page heading.
 */
export function useHeadingAfterPanel(openId: string | null, rows: readonly { id: string }[] | undefined) {
  const open = useRef(false)
  const from = useRef<string | null>(null)
  useEffect(() => {
    if (openId) { open.current = true; from.current = openId; return }
    const gone = from.current !== null && rows !== undefined && !rows.some((r) => r.id === from.current)
    if (open.current || gone) focusHeading()
    open.current = false
    if (gone) from.current = null
  }, [openId, rows])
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
