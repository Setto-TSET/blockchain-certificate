import { msgOf } from '../../lib/messages'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { CheckIcon, CrossIcon } from './Icons'

export type DialogResult = { ok: true; title: string; detail?: string } | { ok: false; code: string; detail?: string }

/** §8.1 modal level: issue, revoke, register institution. Failure text always comes from messages.ts. */
export function ResultDialog({ result, onClose, retry, closeLabel = 'ปิด' }: { result: DialogResult | null; onClose: () => void; retry?: () => void; closeLabel?: string }) {
  const m = result && !result.ok ? msgOf(result.code) : null
  return (
    <Dialog open={result !== null} title={result?.ok ? result.title : (m?.title ?? '')} onClose={onClose}>
      {result && (
        <span aria-hidden="true" className={`grid size-14 place-items-center rounded-full border border-field ${result.ok ? 'bg-brand text-ink' : 'bg-paper text-void'}`}>
          {result.ok ? <CheckIcon size={30} className="draw-in" /> : <CrossIcon size={30} className="draw-in" />}
        </span>
      )}
      {result?.ok ? result.detail && <p>{result.detail}</p> : m && (
        <>
          <p>{m.detail}</p>
          {result && !result.ok && result.detail && <p className="whitespace-pre-line wrap-anywhere">{result.detail}</p>}
          {m.action && <p className="text-ink-soft">{m.action}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-3">
        {!result?.ok && retry && <Button onClick={retry}>ลองอีกครั้ง</Button>}
        <Button variant={result?.ok ? 'primary' : 'secondary'} onClick={onClose}>{result?.ok ? closeLabel : 'ปิด'}</Button>
      </div>
    </Dialog>
  )
}
