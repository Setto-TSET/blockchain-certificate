import { useLayoutEffect, useRef, useState } from 'react'
import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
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
  const again = () => {
    setBusy(true)
    trying.current = true
    void onRetry().then(() => { setBusy(false); trying.current = false })
  }
  return (
    <div ref={box} className="flex flex-col items-start gap-3">
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <Button type="button" variant="secondary" loading={busy} onClick={again}>ลองอีกครั้ง</Button>}
    </div>
  )
}
