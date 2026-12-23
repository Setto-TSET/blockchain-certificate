import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { revokeCertificate, type IssuedCert } from '../../services/certificates'
import { useReauth } from '../auth/useReauth'

const REASONS = ['ข้อมูลในเกียรติบัตรไม่ถูกต้อง', 'ออกให้ผู้รับผิดคน', 'ผู้รับไม่มีสิทธิ์ได้รับ', 'ออกซ้ำ'] as const
const OTHER = 'อื่น ๆ'
/** Each revocation is its own blockchain transaction (15–40 s); keep a run short enough to finish inside the reauth window. */
export const MAX_REVOKE = 10

export function RevokeDialog({ instId, open, items, onClose, onDone }: {
  instId: string; open: boolean; items: IssuedCert[]; onClose: () => void; onDone: (failedIds: string[]) => void
}) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [choice, setChoice] = useState<string>(REASONS[0])
  const [other, setOther] = useState('')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const reason = (choice === OTHER ? other : choice).trim()
  const close = () => { if (!progress) { setError(null); onClose() } }

  const run = async () => {
    if (!reason) return setError('reason_required')
    if (items.length === 0) return setError('revoke_selection_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    let failed: IssuedCert[] = []
    setProgress({ done: 0, total: items.length })
    for (const [i, c] of items.entries()) {
      let r = await revokeCertificate(c.id, reason)
      if (!r.ok && r.code === 'reauth_required') {
        // A long run can outlive the reauth window: confirm again and carry on, or stop here with the rest still ticked.
        if (!(await ensure())) { failed = [...failed, ...items.slice(i)]; break }
        r = await revokeCertificate(c.id, reason)
      }
      if (!r.ok) failed = [...failed, c]
      setProgress({ done: i + 1, total: items.length })
    }
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
    await qc.invalidateQueries({ queryKey: ['inst-dashboard', instId] })
    // Only now: until the list has refreshed, a second press would send the same revocations again.
    setProgress(null)
    onDone(failed.map((c) => c.id))
    onClose()
    const ok = items.length - failed.length
    setResult(failed.length === 0
      ? { ok: true, title: 'เพิกถอนเกียรติบัตรแล้ว', detail: `เพิกถอน ${ok} ใบ ใครตรวจสอบจะเห็นสถานะ ถูกเพิกถอน` }
      : { ok: false, code: 'revoke_partial', detail: `สำเร็จ ${ok} ใบ ไม่สำเร็จ ${failed.length} ใบ: ${failed.map((c) => c.recipient_name).join(', ')}` })
  }

  return (
    <>
      <Dialog open={open} title={`เพิกถอนเกียรติบัตร ${items.length} ใบ`} onClose={close}>
        <fieldset disabled={progress !== null} className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">เหตุผล</legend>
          {[...REASONS, OTHER].map((r) => (
            <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="radio" name="revoke-reason" checked={choice === r} onChange={() => setChoice(r)} className="size-5 accent-primary" />{r}
            </label>
          ))}
          {choice === OTHER && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">ระบุเหตุผล</span>
              <textarea className="rounded-md border border-field bg-paper px-4 py-2 text-base" rows={3} maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} />
            </label>
          )}
        </fieldset>
        <div>
          <p className="font-medium">ผู้รับ</p>
          <ul className="max-h-48 list-disc overflow-y-auto pl-6">{items.map((c) => <li key={c.id}>{c.recipient_name}</li>)}</ul>
        </div>
        <p className="font-medium text-void">เพิกถอนแล้วย้อนกลับไม่ได้ ใครตรวจสอบจะเห็นว่าถูกเพิกถอนพร้อมเหตุผล</p>
        <p className="text-ink-soft">ระบบจะบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที กรุณาอย่าปิดหน้านี้</p>
        {progress && <p aria-live="polite" className="font-medium">กำลังเพิกถอน {progress.done}/{progress.total}…</p>}
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" loading={progress !== null} onClick={() => void run()}>ยืนยันการเพิกถอน</Button>
          <Button variant="secondary" disabled={progress !== null} onClick={close}>ยกเลิก</Button>
        </div>
      </Dialog>
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </>
  )
}
