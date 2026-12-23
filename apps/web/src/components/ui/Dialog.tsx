import { useEffect, useId, useRef, type ReactNode } from 'react'

/** Native <dialog>: focus trap, Esc to close and focus return come from the browser (DESIGN_SYSTEM a11y rules).
 *  `side`: a panel on the right, full screen on a phone (certificate details). */
export function Dialog({ open, title, onClose, children, side = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    // jsdom has no showModal/close; fall back to the attribute so tests see the same content.
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    }
    if (!open && d.open) {
      if (typeof d.close === 'function') d.close()
      else d.removeAttribute('open')
    }
  }, [open])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={titleId}
      className={`auth-pop overflow-y-auto overscroll-contain bg-paper p-6 text-ink shadow-card backdrop:bg-veil md:p-8 ${side
        ? 'side-panel ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-none sm:w-[30rem] sm:rounded-l-lg'
        : 'm-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] rounded-lg'}`}>
      {open && (
        <div className="flex flex-col gap-4">
          <h2 id={titleId} className="font-display text-2xl">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}
