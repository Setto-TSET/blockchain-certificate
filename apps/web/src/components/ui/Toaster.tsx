import { useEffect, useState } from 'react'
import { dismissToast, subscribeToasts, type Toast } from '../../lib/notify'

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([])
  useEffect(() => subscribeToasts(setItems), [])
  return (
    <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96">
      {items.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-md border-l-4 bg-surface p-3 shadow-card ${t.kind === 'success' ? 'border-seal' : 'border-void'}`}>
          <span aria-hidden="true">{t.kind === 'success' ? '✅' : '❌'}</span>
          <div className="flex-1">
            <p className="font-semibold">{t.title}</p>
            {t.detail && <p>{t.detail}</p>}
            {t.action && <p className="text-ink-soft">{t.action}</p>}
          </div>
          <button type="button" onClick={() => dismissToast(t.id)} className="min-h-11 min-w-11 rounded-md" aria-label="ปิดข้อความ">✕</button>
        </div>
      ))}
    </div>
  )
}
