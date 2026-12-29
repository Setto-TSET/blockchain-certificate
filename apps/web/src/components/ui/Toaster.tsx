import { CheckIcon, CrossIcon } from './Icons'
import { useEffect, useRef, useState } from 'react'
import { dismissToast, lastToastId, subscribeToasts, type Toast } from '../../lib/notify'

/** The page has one, and so has every open dialog (Dialog.tsx): the page is inert behind it, and its messages cannot be pressed.
 *  All lie in the same place, so only the one in the dialog opened last is drawn. */
export function Toaster() {
  const [items, setItems] = useState<Toast[]>([])
  const [top, setTop] = useState(true)
  const [before] = useState(lastToastId) // messages up to this one were on the screen already: not again
  const from = useRef<HTMLElement | null>(null) // had the focus before a button in here
  useEffect(() => subscribeToasts((all, isTop) => { setItems(all); setTop(isTop) }), [])
  // A popover: not cut off by the dialog it is in, and, shown again for each change, above everything opened since.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current?.showPopover) return
    box.current.hidePopover()
    if (items.length > 0) box.current.showPopover()
  }, [items])
  return (
    <div ref={box} popover={'showPopover' in HTMLElement.prototype ? 'manual' : undefined} aria-live="polite"
      onFocus={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) from.current = e.relatedTarget as HTMLElement | null }}
      className={`${top ? '' : 'invisible '}fixed top-auto m-0 w-auto overflow-visible border-0 bg-transparent p-0 text-ink inset-x-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4rem+var(--bar-h,0px))] z-50 flex flex-col gap-2 sm:left-auto sm:w-96 md:right-8`}>
      {items.map((t) => (
        <div key={t.id} {...(t.id > before ? { role: t.kind === 'error' ? 'alert' : 'status' } : { 'aria-live': 'off' })}
          className={`${t.id > before ? 'animate-toast ' : ''}flex items-start gap-3 rounded-md bg-paper p-3 shadow-card`}>
          <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-field ${t.kind === 'success' ? 'bg-brand text-ink' : 'bg-paper text-void'}`}>
            {t.kind === 'success' ? <CheckIcon size={16} className={t.id > before ? 'draw-in' : ''} /> : <CrossIcon size={16} className={t.id > before ? 'draw-in' : ''} />}
          </span>
          <div className="flex-1">
            <p className="font-semibold">{t.title}</p>
            {t.detail && <p>{t.detail}</p>}
            {t.action && <p className="text-ink-soft">{t.action}</p>}
          </div>
          <button type="button" onClick={() => { if (from.current?.isConnected) from.current.focus({ preventScroll: true }); dismissToast(t.id) }} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface-sunk" aria-label="ปิดข้อความ"><CrossIcon size={18} /></button>
        </div>
      ))}
    </div>
  )
}
