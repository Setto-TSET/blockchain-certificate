import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { listIssued, PAGE_SIZE, retryCertificate, revokeCertificate, type IssuedCert } from '../../services/certificates'
import { useReauth } from '../auth/useReauth'

const REVOKE_REASONS = ['ข้อมูลในใบรับรองไม่ถูกต้อง', 'ออกให้ผู้รับผิดคน', 'ผู้รับไม่มีสิทธิ์ได้รับ', 'ออกซ้ำ'] as const
const OTHER = 'อื่น ๆ'
const fieldClass = 'min-h-11 rounded-md border border-rule bg-surface px-3 text-base'
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '—')

export function IssuedPage() {
  const { instId = '' } = useParams()
  const qc = useQueryClient()
  const [page, setPage] = useState(0)
  const [revoking, setRevoking] = useState<IssuedCert | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const { ensure, dialog } = useReauth()
  const q = useQuery({ queryKey: ['issued', instId, page], queryFn: () => listIssued(instId, page) })
  const pages = Math.max(1, Math.ceil((q.data?.total ?? 0) / PAGE_SIZE))
  const refresh = () => qc.invalidateQueries({ queryKey: ['issued', instId] })

  const retry = async (c: IssuedCert) => {
    if (!(await ensure())) return setResult({ ok: false, code: 'reauth_required' })
    setBusyId(c.id)
    const r = await retryCertificate(c.id)
    setBusyId(null)
    setResult(r.ok ? { ok: true, title: 'ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว', detail: `สถานะ: ${CERT_STATUS_LABEL[r.data.status]}` } : r)
    await refresh()
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">ใบรับรองที่ออกแล้ว</h1>
      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.rows.length === 0 && <p>ยังไม่มีใบรับรองที่ออก</p>}
      {q.data && q.data.rows.length > 0 && (
        <div role="region" aria-labelledby="issued-caption" tabIndex={0} className="overflow-x-auto rounded-lg bg-surface shadow-card">
          <table className="w-full min-w-[40rem] text-left">
            <caption id="issued-caption" className="sr-only">ใบรับรองที่ออกแล้ว</caption>
            <thead className="border-b border-rule">
              <tr><th scope="col" className="p-3">ผู้รับ</th><th scope="col" className="p-3">ชื่อกิจกรรม/หลักสูตร</th><th scope="col" className="p-3">วันที่ออก</th><th scope="col" className="p-3">สถานะ</th><th scope="col" className="p-3"><span className="sr-only">การทำรายการ</span></th></tr>
            </thead>
            <tbody>
              {q.data.rows.map((c) => (
                <tr key={c.id} className="border-b border-rule last:border-0">
                  <td className="p-3">{c.recipient_name}<br /><span className="text-sm text-ink-soft">{c.student_email}</span></td>
                  <td className="min-w-48 p-3">{c.activity_name}</td>
                  <td className="whitespace-nowrap p-3">{date(c.issued_at ?? c.created_at)}</td>
                  <td className="whitespace-nowrap p-3">{CERT_STATUS_LABEL[c.status]}</td>
                  <td className="p-3">
                    {(c.status === 'verified' || c.status === 'unclaimed') && <Button variant="secondary" onClick={() => setRevoking(c)}>เพิกถอน</Button>}
                    {c.status === 'failed' && <Button variant="secondary" loading={busyId === c.id} onClick={() => void retry(c)}>ลองอีกครั้ง</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="เลื่อนหน้า" className="flex items-center gap-3">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>ก่อนหน้า</Button>
          <span>หน้า {page + 1} / {pages}</span>
          <Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>ถัดไป</Button>
        </nav>
      )}
      <RevokeDialog
        cert={revoking}
        onClose={() => setRevoking(null)}
        onDone={async (r) => {
          setRevoking(null)
          setResult(r)
          await refresh()
        }}
        ensure={ensure}
      />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </section>
  )
}

export function RevokeDialog({ cert, onClose, onDone, ensure }: {
  cert: IssuedCert | null; onClose: () => void; onDone: (r: DialogResult) => void | Promise<void>; ensure: () => Promise<boolean>
}) {
  const [choice, setChoice] = useState<string>(REVOKE_REASONS[0])
  const [other, setOther] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reason = (choice === OTHER ? other : choice).trim()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!cert) return
    if (!reason) return setError('reason_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await revokeCertificate(cert.id, reason)
    setBusy(false)
    await onDone(r.ok ? { ok: true, title: 'เพิกถอนใบรับรองแล้ว', detail: `${cert.activity_name} ของ ${cert.recipient_name} มีสถานะ ถูกเพิกถอน` } : r)
  }

  return (
    <Dialog open={cert !== null} title="เพิกถอนใบรับรอง" onClose={onClose}>
      {cert && (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          <p>{cert.activity_name} ของ <strong>{cert.recipient_name}</strong></p>
          <p className="text-ink-soft">เพิกถอนแล้วย้อนกลับไม่ได้ ใครตรวจสอบใบรับรองนี้จะเห็นว่าถูกเพิกถอน</p>
          <label className="flex flex-col gap-1">
            <span className="font-medium">เหตุผล</span>
            <select className={fieldClass} value={choice} onChange={(e) => setChoice(e.target.value)}>
              {[...REVOKE_REASONS, OTHER].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          {choice === OTHER && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">ระบุเหตุผล</span>
              <textarea className={`${fieldClass} py-2`} rows={3} maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} />
            </label>
          )}
          <FormError code={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}>เพิกถอนใบรับรอง</Button>
            <Button type="button" variant="secondary" onClick={onClose}>ยกเลิก</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
