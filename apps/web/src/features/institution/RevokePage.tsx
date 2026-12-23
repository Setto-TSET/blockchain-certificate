import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CertThumb } from '../../components/CertThumb'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { listIssued, revokeCertificate, type IssuedCert } from '../../services/certificates'
import { useReauth } from '../auth/useReauth'
import { SearchForm } from '../../components/ui/SearchForm'
import { CertCode } from '../../components/CertCode'
import { EmptyState } from '../../components/ui/EmptyState'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

export const REVOKE_REASONS = ['ข้อมูลในเกียรติบัตรไม่ถูกต้อง', 'ออกให้ผู้รับผิดคน', 'ผู้รับไม่มีสิทธิ์ได้รับ', 'ออกซ้ำ'] as const
const OTHER = 'อื่น ๆ'
/** Each revoke is its own blockchain transaction (15–40 s); keep a batch short enough to finish inside the reauth window. */
export const MAX_BATCH = 10
const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 py-2 text-base'

/** /institution/:id/revoke — book figs 21–22: search by activity, pick a reason, tick several certificates, เพิกถอน (D-042). */
export function RevokePage() {
  const { instId = '' } = useParams()
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const setQ = (v: string) => setParams(v ? { q: v } : {}, { replace: true })
  const [choice, setChoice] = useState<string>(REVOKE_REASONS[0])
  const [other, setOther] = useState('')
  const [viewing, setViewing] = useState<IssuedCert | null>(null)
  const [picked, setPicked] = useState<Map<string, IssuedCert>>(new Map())
  const [confirming, setConfirming] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const list = useQuery({ queryKey: ['issued', instId, 'live', q], queryFn: () => listIssued(instId, 0, { q, live: true, size: 60 }), staleTime: 0 })
  const reason = (choice === OTHER ? other : choice).trim()

  const toggle = (c: IssuedCert) => setPicked((m) => {
    const next = new Map(m)
    if (next.has(c.id)) next.delete(c.id)
    else if (next.size < MAX_BATCH) next.set(c.id, c)
    return next
  })

  const ask = () => {
    if (!reason) return setError('reason_required')
    if (picked.size === 0) return setError('revoke_selection_required')
    setError(null)
    setConfirming(true)
  }

  const run = async () => {
    if (!(await ensure())) return setError('reauth_required')
    const items = [...picked.values()]
    const failed: string[] = []
    setProgress({ done: 0, total: items.length })
    for (const [i, c] of items.entries()) {
      let r = await revokeCertificate(c.id, reason)
      // A long batch can outlive the reauth window: confirm again once, then carry on.
      if (!r.ok && r.code === 'reauth_required' && (await ensure())) r = await revokeCertificate(c.id, reason)
      if (!r.ok) failed.push(c.activity_name + ' ของ ' + c.recipient_name)
      setProgress({ done: i + 1, total: items.length })
    }
    setProgress(null)
    setConfirming(false)
    setPicked(new Map())
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
    const ok = items.length - failed.length
    setResult(failed.length === 0
      ? { ok: true, title: 'เพิกถอนเกียรติบัตรแล้ว', detail: `เพิกถอน ${ok} ใบ ใครตรวจสอบจะเห็นสถานะ ถูกเพิกถอน` }
      : { ok: false, code: 'revoke_partial', detail: `สำเร็จ ${ok} ใบ ไม่สำเร็จ ${failed.length} ใบ: ${failed.join(', ')}` })
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="เพิกถอนเกียรติบัตร" lead="เพิกถอนแล้วย้อนกลับไม่ได้ ใครตรวจสอบเกียรติบัตรที่เพิกถอนจะเห็นว่าถูกเพิกถอนพร้อมเหตุผล" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="flex flex-col gap-5 rounded-lg bg-paper p-6 shadow-card lg:self-start">
          <div className="flex flex-col gap-1">
            <span className="font-medium">ชื่อกิจกรรม</span>
            <SearchForm label="ค้นหาจากชื่อกิจกรรม" placeholder="ชื่อกิจกรรม หรือชื่อผู้รับ" initial={q} onSearch={setQ} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-medium">เหตุผล</legend>
            {[...REVOKE_REASONS, OTHER].map((r) => (
              <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="radio" name="reason" value={r} checked={choice === r} onChange={() => setChoice(r)} className="size-5 accent-ink" />
                <span>{r}</span>
              </label>
            ))}
            {choice === OTHER && (
              <label className="flex flex-col gap-1">
                <span className="font-medium">ระบุเหตุผล</span>
                <textarea className={fieldClass} rows={3} maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} />
              </label>
            )}
          </fieldset>
          <p><span className="font-medium">วันที่เพิกถอน</span> {thaiDate(new Date().toISOString())}</p>
          <FormError code={error} />
          <Button onClick={ask} className="w-fit">เพิกถอน{picked.size > 0 ? ` (${picked.size})` : ''}</Button>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl">เกียรติบัตร</h2>
            <p className="text-ink-soft" aria-live="polite">เลือกแล้ว {picked.size} ใบ (ครั้งละไม่เกิน {MAX_BATCH} ใบ)</p>
          </div>
          {list.isPending && <SkeletonCards framed aspect="aspect-[4/3]" gridClass="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4" />}
          {list.isError && <FormError code="network_error" />}
          {list.data?.rows.length === 0 && <EmptyState title={q ? `ไม่พบเกียรติบัตรที่ตรงกับ “${q}”` : 'ไม่มีเกียรติบัตรที่เพิกถอนได้'} />}
          {list.data && list.data.rows.length > 0 && (
            <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
              {list.data.rows.map((c) => {
                const on = picked.has(c.id)
                const full = !on && picked.size >= MAX_BATCH
                return (
                  <li key={c.id} className="flex flex-col gap-2 rounded-lg bg-paper p-3 shadow-card">
                    <label className={`flex flex-1 cursor-pointer flex-col gap-2 rounded-md has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${on ? 'ring-2 ring-ink' : ''} ${full ? 'opacity-60' : ''}`}>
                      <span className="relative">
                        <CertThumb cid={c.ipfs_cid} mime={c.mime_type} status={c.status} />
                        <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(c)} className="absolute left-2 top-2 size-6 accent-ink"
                          aria-label={`เลือก ${c.activity_name} ของ ${c.recipient_name}`} />
                      </span>
                      <span className="font-medium leading-snug">{c.activity_name}</span>
                      <span className="text-ink-soft">{c.recipient_name}</span>
                    </label>
                    <Button variant="secondary" className="w-full" disabled={!c.ipfs_cid} onClick={() => setViewing(c)}
                      aria-label={`ดูไฟล์ ${c.activity_name} ของ ${c.recipient_name}`}>ดูไฟล์</Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={confirming} title={`เพิกถอนเกียรติบัตร ${picked.size} ใบ`} onClose={() => { if (!progress) setConfirming(false) }}>
        <p>เหตุผล: <strong>{reason}</strong></p>
        <ul className="flex max-h-48 list-disc flex-col gap-1 overflow-y-auto pl-6">
          {[...picked.values()].map((c) => <li key={c.id}>{c.activity_name} ของ {c.recipient_name}</li>)}
        </ul>
        <p className="text-ink-soft">ระบบจะบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที กรุณาอย่าปิดหน้านี้</p>
        {progress && <p aria-live="polite" className="font-medium">กำลังเพิกถอน {progress.done}/{progress.total}…</p>}
        <div className="flex flex-wrap gap-3">
          <Button loading={progress !== null} onClick={() => void run()}>ยืนยันการเพิกถอน</Button>
          <Button variant="secondary" disabled={progress !== null} onClick={() => setConfirming(false)}>ยกเลิก</Button>
        </div>
      </Dialog>
      <Dialog open={viewing !== null} title={viewing ? `${viewing.activity_name} · ${viewing.recipient_name}` : ''} onClose={() => setViewing(null)}>
        {viewing?.ipfs_cid && (
          <div className="flex flex-col gap-4">
            <div className="aspect-[842/595] w-full overflow-hidden rounded-md border border-rule bg-surface-sunk">
              {viewing.mime_type?.startsWith('image/')
                ? <img src={`${gateway}/${viewing.ipfs_cid}`} alt={`เกียรติบัตร ${viewing.activity_name}`} className="size-full object-contain" />
                : <iframe title={`ไฟล์เกียรติบัตร ${viewing.activity_name}`} src={`${gateway}/${viewing.ipfs_cid}#toolbar=0&view=FitH`} className="size-full bg-paper" />}
            </div>
            <CertCode id={viewing.id} />
            <div className="flex flex-wrap gap-2">
              <a href={`${gateway}/${viewing.ipfs_cid}`} target="_blank" rel="noreferrer"
                className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">เปิดในแท็บใหม่</a>
              <Button variant="secondary" onClick={() => setViewing(null)}>ปิด</Button>
            </div>
          </div>
        )}
      </Dialog>
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </section>
  )
}
