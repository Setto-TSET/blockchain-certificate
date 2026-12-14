import { useEffect, useRef, useState } from 'react'
import { CheckIcon } from '../components/ui/Icons'
import { copyText } from './clipboard'
import { notifyResult } from './notify'

/**
 * Copy with feedback on the button itself (D-067): after a successful copy the button reads "✓ คัดลอกแล้ว" for 1.5 s,
 * then returns to its label. The toast still says what was copied, so screen readers hear it once.
 */
export function useCopied(value: string, notice: string, ms = 1500) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    const ok = await copyText(value)
    notifyResult(ok ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, notice)
    if (!ok) return
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), ms)
  }
  return { copied, copy }
}

/** The button text: the label, or a check that pops in with "คัดลอกแล้ว". */
export function CopyLabel({ copied, children }: { copied: boolean; children: string }) {
  return copied
    ? <span className="inline-flex items-center gap-1"><CheckIcon size={18} className="pop-check" />คัดลอกแล้ว</span>
    : <>{children}</>
}
