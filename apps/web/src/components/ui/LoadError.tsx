import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
import { FormError } from './FormError'

/** A part of a page that could not be loaded: what went wrong, and one button that tries only that part again. */
export function LoadError({ code = 'network_error', onRetry }: { code?: string; onRetry: () => Promise<unknown> }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <Button variant="secondary" onClick={(e) => { const b = e.currentTarget; void onRetry().then(() => focusHeading(b)) }}>ลองอีกครั้ง</Button>}
    </div>
  )
}
