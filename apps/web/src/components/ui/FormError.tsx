import { useEffect, useRef } from 'react'
import { msgOf } from '../../lib/messages'
import { CrossIcon } from './Icons'

export function FormError({ code }: { code: string | null | undefined }) {
  const box = useRef<HTMLDivElement>(null)
  // The error often renders below the fold of a scrolling dialog (e.g. register wizard): bring it into view,
  // centred so a sticky action bar underneath cannot cover it. Optional call: jsdom has no scrollIntoView.
  useEffect(() => {
    if (code) box.current?.scrollIntoView?.({ block: 'center' })
  }, [code])

  if (!code) return null
  const m = msgOf(code)
  return (
    <div ref={box} role="alert" className="animate-shake flex items-start gap-3 rounded-md border border-field bg-surface-sunk p-3">
      <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-field bg-paper text-void"><CrossIcon size={14} className="draw-in" /></span>
      <div className="min-w-0">
        <p className="font-semibold">{m.title}</p>
        <p>{m.detail}</p>
        {m.action && <p className="text-ink-soft">{m.action}</p>}
      </div>
    </div>
  )
}
