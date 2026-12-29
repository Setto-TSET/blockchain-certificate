import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { Chain } from '../../components/ui/Chain'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { msgOf } from '../../lib/messages'
import { revokeCertificate, type IssuedCert } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'

const REASONS = ['ข้อมูลในเกียรติบัตรไม่ถูกต้อง', 'ออกให้ผู้รับผิดคน', 'ผู้รับไม่มีสิทธิ์ได้รับ', 'ออกซ้ำ'] as const
const OTHER = 'อื่น ๆ'
/** Each revocation is its own blockchain transaction (15–40 s); keep a run short enough to finish inside the reauth window. */
export const MAX_REVOKE = 10
/** With these the transaction may already be on the chain: the certificate cannot be called still valid. */
const UNKNOWN = new Set(['chain_pending', 'network_error', 'internal_error'])
const names = (list: IssuedCert[]) => list.map((c) => c.recipient_name).join(', ')
const focusHeading = () => document.getElementById('page-heading')?.focus()

export function RevokeDialog({ instId, open, items, onClose, onDone }: {
  instId: string; open: boolean; items: IssuedCert[]; onClose: () => void; onDone: (failedIds: string[]) => void
}) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  const [choice, setChoice] = useState<string>(REASONS[0])
  const [other, setOther] = useState('')
  /** The run in progress, with the list it was started on. Set before the identity check, so a second press finds the button locked. */
  const [running, setRunning] = useState<{ items: IssuedCert[]; done: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const refocus = useRef(false)
  const busy = running !== null
  const shown = running?.items ?? items
  const reason = (choice === OTHER ? other : choice).trim()
  const close = () => { if (!busy) { setError(null); onClose() } }

  // After the result closes, the button that opened the run is gone. This runs after the dialog's own close.
  useEffect(() => {
    if (result || !refocus.current) return
    refocus.current = false
    focusHeading()
  }, [result])

  const run = async () => {
    if (!reason) return setError('reason_required')
    if (items.length === 0) return setError('revoke_selection_required')
    setError(null)
    setRunning({ items, done: 0 })
    try {
      // A throw must not leave the locked dialog locked: a refused identity check sends nothing, a lost send has an unknown outcome.
      const confirm = () => ensure().catch(() => false)
      const send = (id: string) => revokeCertificate(id, reason).catch(() => ({ ok: false as const, code: 'internal_error' }))
      if (!(await confirm())) return setError('reauth_required')
      let failed: { cert: IssuedCert; code: string }[] = []
      for (const [i, c] of items.entries()) {
        let r = await send(c.id)
        if (!r.ok && r.code === 'reauth_required') {
          // A long run can outlive the reauth window: confirm again and carry on, or stop here with the rest still ticked.
          if (!(await confirm())) { failed = [...failed, ...items.slice(i).map((cert) => ({ cert, code: 'reauth_required' }))]; break }
          r = await send(c.id)
        }
        if (!r.ok) failed = [...failed, { cert: c, code: r.code }]
        setRunning({ items, done: i + 1 })
      }
      const known = failed.filter((f) => !UNKNOWN.has(f.code))
      const unknown = failed.filter((f) => UNKNOWN.has(f.code)).map((f) => f.cert)
      const revoked = new Set(items.filter((c) => !failed.some((f) => f.cert.id === c.id)).map((c) => c.id))

      // Mark what was sent before refreshing, so it cannot be ticked again while the list is old. The next fetch replaces these rows.
      await qc.cancelQueries({ queryKey: ['issued', instId] })
      qc.setQueryData<IssuedCert[]>(['issued', instId], (rows) => rows?.map((c) =>
        revoked.has(c.id) ? { ...c, status: 'revoked' } : unknown.some((u) => u.id === c.id) ? { ...c, unconfirmed: true } : c))
      // Not awaited: the result must not wait for the network.
      void qc.invalidateQueries({ queryKey: ['issued', instId] })
      void qc.invalidateQueries({ queryKey: ['inst-dashboard', instId] })

      onDone(known.map((f) => f.cert.id))
      onClose()
      refocus.current = known.length === 0
      if (failed.length === 0) return setResult({ ok: true, title: 'เพิกถอนเกียรติบัตรแล้ว', detail: `เพิกถอน ${revoked.size} ใบ ใครตรวจสอบจะเห็นสถานะ ถูกเพิกถอน` })
      const reasons = [...new Set(known.map((f) => msgOf(f.code).title))]
      setResult({ ok: false, code: unknown.length > 0 ? 'revoke_unknown' : 'revoke_partial', detail: [
        `สำเร็จ ${revoked.size} ใบ ไม่สำเร็จ ${known.length} ใบ`,
        ...reasons.map((t) => `${t}: ${names(known.filter((f) => msgOf(f.code).title === t).map((f) => f.cert))}`),
        ...(unknown.length > 0 ? [`ยังไม่ทราบผล ${unknown.length} ใบ: ${names(unknown)}`] : []),
      ].join('\n') })
    } finally {
      setRunning(null)
    }
  }

  return (
    <>
      <Dialog open={open} locked={busy} title={`เพิกถอนเกียรติบัตร ${shown.length} ใบ`} onClose={close}>
        {inst.data?.name && <p className="break-words font-medium">สถาบัน: {inst.data.name}</p>}
        <fieldset disabled={busy} className="flex flex-col gap-1">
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
          <ul className="max-h-48 list-disc overflow-y-auto pl-6">{shown.map((c) => <li key={c.id}>{c.recipient_name}</li>)}</ul>
        </div>
        <p className="font-medium text-void">เพิกถอนแล้วย้อนกลับไม่ได้ ใครตรวจสอบจะเห็นว่าถูกเพิกถอนพร้อมเหตุผล</p>
        <p className="text-ink-soft">ระบบจะบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที กรุณาอย่าปิดหน้านี้</p>
        {running && (
          <div className="flex flex-col gap-2">
            <p aria-live="polite" className="flex items-center gap-3 font-medium"><Chain /><span>กำลังเพิกถอน {running.done}/{running.items.length}…</span></p>
            <ProgressBar label="ความคืบหน้าการเพิกถอน" value={running.done} max={running.items.length} text={`${running.done} จาก ${running.items.length} ใบ`} running />
          </div>
        )}
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" loading={busy} onClick={() => void run()}>เพิกถอนเกียรติบัตร</Button>
          <Button variant="secondary" disabled={busy} onClick={close}>ยกเลิก</Button>
        </div>
      </Dialog>
      {busy && <LeaveGuard />}
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </>
  )
}
