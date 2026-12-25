import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Toaster } from './Toaster'

// jsdom has no showModal/close; fall back to the attribute so tests see the same content.
const show = (d: HTMLDialogElement) => {
  if (typeof d.showModal === 'function') d.showModal()
  else d.setAttribute('open', '')
}

/** Native <dialog>: focus trap, Esc to close and focus return come from the browser (DESIGN_SYSTEM a11y rules).
 *  `side`: a panel on the right, full screen on a phone (certificate details), so it has a close button at the top.
 *  `locked`: neither Esc nor the button closes it, for work that carries on whether or not the dialog is visible. */
export function Dialog({ open, title, onClose, children, side = false, locked = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; side?: boolean; locked?: boolean }) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) show(d)
    if (!open && d.open) {
      if (typeof d.close === 'function') d.close()
      else d.removeAttribute('open')
    }
  }, [open])
  // A button that goes away with what it did, or ends up disabled, would drop the focus to the page behind: the title takes it.
  useEffect(() => {
    const d = ref.current
    if (!open || !d) return
    let last = d.contains(document.activeElement) ? document.activeElement : null // opening already gave it to a control
    const onFocus = (e: FocusEvent) => { last = e.target as Element }
    const watch = new MutationObserver(() => {
      if (!last || (last.isConnected && !last.matches(':disabled:not([aria-busy])'))) return
      const at = document.activeElement
      const heading = document.getElementById(titleId)
      if (!heading || (at !== last && at !== document.body)) return
      heading.tabIndex = -1 // only now: a dialog that opens gives the focus to its first control
      heading.focus({ preventScroll: true }) // the person stays at the place where they worked
    })
    d.addEventListener('focusin', onFocus)
    watch.observe(d, { subtree: true, childList: true, attributeFilter: ['disabled', 'aria-busy'] })
    return () => { d.removeEventListener('focusin', onFocus); watch.disconnect() }
  }, [open, titleId])
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      // React bubbles both events up the component tree: a dialog nested in this one answers for itself.
      onCancel={(e) => { if (e.target === e.currentTarget && locked) e.preventDefault() }}
      // Chrome closes on a second Esc even when cancel was prevented: open it again.
      onClose={(e) => { if (e.target !== e.currentTarget) return; const d = ref.current; if (locked && open && d) show(d); else onClose() }}
      className={`auth-pop overflow-y-auto overscroll-contain bg-paper p-6 text-ink shadow-card backdrop:bg-veil md:p-8 ${side
        ? 'side-panel ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-none sm:w-[30rem] sm:rounded-l-lg'
        : 'm-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] rounded-lg'}`}>
      {open && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="min-w-0 wrap-anywhere font-display text-2xl">{title}</h2>
            {side && (
              <button type="button" onClick={onClose} disabled={locked} aria-label="ปิด"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-field bg-paper transition-colors duration-150 enabled:hover:bg-brand disabled:opacity-50">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
              </button>
            )}
          </div>
          {children}
          <Toaster />
        </div>
      )}
    </dialog>
  )
}
