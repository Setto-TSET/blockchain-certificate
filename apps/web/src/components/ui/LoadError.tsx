import { useState } from 'react'
import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
import { FormError } from './FormError'

/** A part of a page that could not be loaded: what went wrong, and one button that tries only that part again. */
export function LoadError({ code = 'network_error', onRetry }: { code?: string; onRetry: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const again = (button: HTMLElement) => {
    setBusy(true)
    void onRetry().then(() => { setBusy(false); focusHeading(button) })
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <Button type="button" variant="secondary" loading={busy} onClick={(e) => again(e.currentTarget)}>ลองอีกครั้ง</Button>}
    </div>
  )
}
