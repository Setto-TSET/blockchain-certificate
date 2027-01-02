import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
import { BrokenChain } from './Chain'
import { FormError } from './FormError'

/** A part of a page that could not be loaded: what went wrong, and one button that tries only that part again. */
export function LoadError({ code = 'network_error', onRetry }: { code?: string; onRetry: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trying = useRef(false)
  // The focus moves only when this goes away with it, whoever brought the data. The cleanup of a layout effect still sees it.
  useLayoutEffect(() => {
    const el = box.current
    return () => {
      const at = document.activeElement
      if (el?.contains(at)) focusHeading(at)
      else if (trying.current) focusHeading() // the busy button had dropped it to body (Chrome)
    }
  }, [])
  // Not reset where the promise resolves: it does so before React hears of the data. This does not run when the data and
  // the end of busy remove this in one go.
  useEffect(() => { if (!busy) trying.current = false }, [busy])
  // forbidden takes the button away while this stays.
  const shown = useRef(code)
  useLayoutEffect(() => {
    if (shown.current !== code && code === 'forbidden') focusHeading()
    shown.current = code
  }, [code])
  const again = () => {
    setBusy(true)
    trying.current = true
    void onRetry().then(() => setBusy(false))
  }
  return (
    <div ref={box} className="flex flex-col items-start gap-3">
      <BrokenChain className="text-ink-soft" />
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <Button type="button" variant="secondary" loading={busy} onClick={again}>ลองอีกครั้ง</Button>}
    </div>
  )
}
