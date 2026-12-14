import { useEffect, useRef, type ReactNode } from 'react'

/** Native <dialog>: focus trap, Esc to close and focus return come from the browser (DESIGN_SYSTEM a11y rules). */
export function Dialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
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
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title"
      className="auth-pop m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] overflow-y-auto overscroll-contain rounded-lg bg-surface p-6 text-ink shadow-card backdrop:bg-ink/55 md:p-8">
      {open && (
        <div className="flex flex-col gap-4">
          <h2 id="dialog-title" className="font-display text-2xl">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}
