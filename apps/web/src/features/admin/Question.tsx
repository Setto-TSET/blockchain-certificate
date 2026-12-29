import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Chain } from '../../components/ui/Chain'
import { FormError } from '../../components/ui/FormError'
import { notifyResult } from '../../lib/notify'

/** Which question is open in a panel. Closing it unanswered gives the focus back to the button that opened it (`autoFocus`). */
export function useAsk<K extends string>() {
  const [ask, setAsk] = useState<K | null>(null)
  const [last, setLast] = useState<K | null>(null)
  return {
    ask, close: () => setAsk(null),
    opener: (k: K) => ({ autoFocus: last === k, onClick: () => { setLast(k); setAsk(k) } }),
  }
}

type Reason = { label: string; value: string; onChange: (v: string) => void; required?: boolean }

/**
 * A question in the page or panel it is about, with no dialog on top. Its heading takes the focus. `onYes` answers with the code of what went
 * wrong; `still()` says whether the question is still on the screen. What went wrong is told here when the question can no longer show it,
 * with `subject` to say whom it was about. `moot`: what it asks no longer fits, so it closes once nothing is being sent.
 */
export function Question({ title, children, yes, danger = false, doing, reason, subject, moot = false, onYes, onNo }: {
  title: string; children?: ReactNode; yes: string; danger?: boolean; doing?: string; reason?: Reason; subject?: string; moot?: boolean; onYes: (still: () => boolean) => Promise<string | null>; onNo: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const live = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { live.current = true; heading.current?.focus(); return () => { live.current = false } }, [])
  const tell = (code: string, about = subject && `${yes} "${subject}" ไม่สำเร็จ`) => notifyResult({ ok: false, code }, '', about)
  useEffect(() => {
    if (!moot || busy) return
    if (error) tell(error, subject && `"${subject}"`) // the change may be what the screen now shows: not said to have failed
    onNo()
  }, [moot, busy]) // eslint-disable-line react-hooks/exhaustive-deps -- once, when it stops fitting
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (reason?.required && !reason.value.trim()) return setError('reject_reason_required')
    setError(null)
    setBusy(true)
    const code = await onYes(() => live.current).catch(() => 'internal_error')
    if (!live.current) { // answered, or its panel was closed on the way: what went wrong is then told on the page
      if (code) tell(code)
      return
    }
    setBusy(false)
    setError(code)
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3 rounded-lg bg-surface-sunk p-4 sm:p-5">
      <h3 ref={heading} tabIndex={-1} className="text-lg">{title}</h3>
      {children}
      {reason && (
        <label className="flex flex-col gap-1">
          <span>{reason.label}</span>
          <textarea rows={3} maxLength={500} value={reason.value} readOnly={busy} aria-required={reason.required} onChange={(e) => reason.onChange(e.target.value)}
            className="rounded-md border border-field bg-paper px-4 py-2 text-base" />
        </label>
      )}
      <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 font-medium empty:hidden">{busy && doing && <><Chain /><span>{doing}</span></>}</p>
      <FormError code={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>{yes}</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onNo}>ยกเลิก</Button>
      </div>
    </form>
  )
}
