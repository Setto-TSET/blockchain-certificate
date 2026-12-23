import { CheckIcon, CrossIcon } from './Icons'
import { useEffect, useState } from 'react'
import { dismissToast, subscribeToasts, type Toast } from '../../lib/notify'

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([])
  useEffect(() => subscribeToasts(setItems), [])
  return (
    <div aria-live="polite" className="fixed inset-x-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4rem+var(--bar-h,0px))] z-50 flex flex-col gap-2 sm:left-auto sm:w-96 md:right-8">
      {items.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'}
          className="animate-toast flex items-start gap-3 rounded-md bg-paper p-3 shadow-card">
          <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-field ${t.kind === 'success' ? 'bg-brand text-ink' : 'bg-paper text-void'}`}>
            {t.kind === 'success' ? <CheckIcon size={16} /> : <CrossIcon size={16} />}
          </span>
          <div className="flex-1">
            <p className="font-semibold">{t.title}</p>
            {t.detail && <p>{t.detail}</p>}
            {t.action && <p className="text-ink-soft">{t.action}</p>}
          </div>
          <button type="button" onClick={() => dismissToast(t.id)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface-sunk" aria-label="ปิดข้อความ"><CrossIcon size={18} /></button>
        </div>
      ))}
    </div>
  )
}
