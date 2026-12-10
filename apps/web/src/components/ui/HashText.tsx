import { copyText } from '../../lib/clipboard'
import { notifyResult } from '../../lib/notify'

/** `0x1a2b3c4d…9f0c` — long ids stay readable; the full value is in the tooltip and the copy button. */
export const shortHash = (v: string) => (v.length > 20 ? `${v.slice(0, 10)}…${v.slice(-6)}` : v)

/**
 * A hash, CID, tx or address (DESIGN_SYSTEM §5): shortened, monospaced, with a copy button.
 * `label` names the value for screen readers and the "copied" notice, e.g. "Token ID".
 */
export function HashText({ value, label, full = false }: { value: string; label: string; full?: boolean }) {
  const copy = async () => notifyResult((await copyText(value)) ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, `คัดลอก${label}แล้ว`)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <code title={value} className={`min-w-0 font-mono ${full ? 'break-all' : 'truncate'}`}>{full ? value : shortHash(value)}</code>
      <button type="button" onClick={() => void copy()} aria-label={`คัดลอก${label}`} className="min-h-11 shrink-0 underline">คัดลอก</button>
    </span>
  )
}
