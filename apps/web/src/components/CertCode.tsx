import { copyText } from '../lib/clipboard'
import { notifyResult } from '../lib/notify'

/**
 * รหัสเกียรติบัตร — the code printed on the PDF that anyone can type into the ตรวจสอบเกียรติบัตร page (/verify).
 * Shown in full (it is the id itself, not a secret) with a copy button.
 */
export function CertCode({ id, label = true }: { id: string; label?: boolean }) {
  const copy = async () => notifyResult((await copyText(id)) ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, 'คัดลอกรหัสเกียรติบัตรแล้ว')
  return (
    <span className="flex flex-wrap items-center gap-2">
      {label && <span className="font-medium">รหัสเกียรติบัตร</span>}
      <code className="break-all rounded-sm bg-surface-sunk px-2 py-1 font-mono text-sm">{id}</code>
      <button type="button" onClick={() => void copy()} aria-label={`คัดลอกรหัสเกียรติบัตร ${id}`}
        className="inline-flex min-h-10 items-center rounded-md border border-ink px-3 font-medium transition-colors duration-150 hover:bg-surface">คัดลอก</button>
    </span>
  )
}
