import { CopyLabel, useCopied } from '../lib/useCopied'

/**
 * รหัสเกียรติบัตร — the code printed on the PDF that anyone can type into the ตรวจสอบเกียรติบัตร page (/verify).
 * Shown in full (it is the id itself, not a secret) with a copy button.
 */
export function CertCode({ id, label = true }: { id: string; label?: boolean }) {
  const { copied, copy } = useCopied(id, 'คัดลอกรหัสเกียรติบัตรแล้ว')
  return (
    <span className="flex flex-wrap items-center gap-2">
      {label && <span className="font-medium">รหัสเกียรติบัตร</span>}
      <code className="break-all rounded-sm bg-surface-sunk px-2 py-1 font-mono text-sm">{id}</code>
      <button type="button" onClick={() => void copy()} aria-label={`คัดลอกรหัสเกียรติบัตร ${id}`}
        className="inline-flex min-h-11 items-center rounded-full border border-field px-3 font-medium transition-colors duration-150 hover:bg-surface"><CopyLabel copied={copied}>คัดลอก</CopyLabel></button>
    </span>
  )
}
