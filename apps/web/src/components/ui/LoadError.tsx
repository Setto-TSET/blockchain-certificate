import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
import { FormError } from './FormError'

/** "ลองอีกครั้ง". It is there until the reading works; then it goes away with the message, and if it had the focus the page heading takes it. */
export function RetryButton({ onRetry }: { onRetry: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const button = useRef<HTMLButtonElement | null>(null)
  const waiting = useRef(false) // it is disabled then, which drops the focus to body
  const had = useRef(false)
  // Asked while the button is still there, acted on when it is gone.
  useLayoutEffect(() => () => {
    const at = document.activeElement
    had.current = button.current !== null && (at === button.current || (waiting.current && (!at || at === document.body)))
  }, [])
  useEffect(() => () => { if (had.current) focusHeading() }, [])
  const retry = async () => {
    waiting.current = true
    setBusy(true)
    await onRetry().catch(() => undefined)
    setBusy(false)
  }
  // The answer is here before the page has it: until the page takes the button away, the button has its focus back.
  useEffect(() => {
    if (busy || !waiting.current) return
    waiting.current = false
    if (!document.activeElement || document.activeElement === document.body) button.current?.focus({ preventScroll: true })
  }, [busy])
  return <Button variant="secondary" loading={busy} onFocus={(e) => { button.current = e.currentTarget }} onClick={(e) => { button.current = e.currentTarget; void retry() }}>ลองอีกครั้ง</Button>
}

/** A part of a page that could not be loaded: what went wrong, and one button that tries only that part again. Keep it mounted while that runs (useLoadFailure). */
export function LoadError({ code = 'network_error', onRetry }: { code?: string; onRetry: () => Promise<unknown> }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <RetryButton onRetry={onRetry} />}
    </div>
  )
}
