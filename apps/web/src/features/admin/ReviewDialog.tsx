import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import type { DialogResult } from '../../components/ui/ResultDialog'
import { setInstitutionApproval, type AdminInstitution } from '../../services/admin'

export type ReviewAction = 'approve' | 'reject' | 'suspend'

const COPY: Record<ReviewAction, { title: string; button: string; done: string; needsReason: boolean; note: string }> = {
  approve: {
    title: 'ยืนยันสถานะสถาบัน', button: 'ยืนยัน', done: 'ทำการเปลี่ยนสถานะเรียบร้อย', needsReason: false,
    note: 'สถาบันจะอัปโหลดเกียรติบัตรได้ทันที ระบบจะบันทึกสิทธิ์ลงบล็อกเชน',
  },
  reject: {
    title: 'ปฏิเสธคำขอยืนยันสถานะ', button: 'ปฏิเสธ', done: 'ทำการเปลี่ยนสถานะเรียบร้อย', needsReason: true,
    note: 'สถาบันจะอัปโหลดเกียรติบัตรไม่ได้ ระบบบันทึกเหตุผลไว้กับคำขอนี้',
  },
  suspend: {
    title: 'ต้องการยกเลิกสถานะหรือไม่', button: 'ยืนยัน', done: 'ทำการเปลี่ยนสถานะเรียบร้อย', needsReason: true,
    note: 'ระบบจะยกเลิกสิทธิ์ของสถาบันบนบล็อกเชน เกียรติบัตรที่ออกไปแล้วจะแสดงเป็น "ถูกเพิกถอน" จนกว่าจะยืนยันสถานะอีกครั้ง',
  },
}
const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 py-2 text-base'

/** approve-institution with reauth (D-021). Reject and suspend both send approve:false (no "rejected" status, D-030). */
export function ReviewDialog({ inst, action, onClose, onDone, ensure }: {
  inst: AdminInstitution | null; action: ReviewAction; onClose: () => void
  onDone: (r: DialogResult) => void | Promise<void>; ensure: () => Promise<boolean>
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const copy = COPY[action]

  const close = () => {
    setReason('')
    setError(null)
    onClose()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!inst) return
    const why = reason.trim()
    if (copy.needsReason && !why) return setError('reject_reason_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await setInstitutionApproval(inst.id, action === 'approve', why || undefined)
    setBusy(false)
    setReason('')
    await onDone(r.ok ? { ok: true, title: copy.done, detail: inst.name } : r)
  }

  return (
    <Dialog open={inst !== null} title={copy.title} onClose={close}>
      {inst && (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          <p className="font-semibold">{inst.name}</p>
          <p className="text-ink-soft">{copy.note}</p>
          {copy.needsReason && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">เหตุผล</span>
              <textarea className={fieldClass} rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
          <FormError code={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}>{copy.button}</Button>
            <Button type="button" variant="secondary" onClick={close}>ยกเลิก</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
