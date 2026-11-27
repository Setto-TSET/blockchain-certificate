import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { listInstitutionsForAdmin, listVerifyQueue, manageUser, setInstitutionApproval, type AdminInstitution, type AdminUser } from '../../services/admin'
import { useReauth } from '../auth/useReauth'
import { ReviewDialog, type ReviewAction } from './ReviewDialog'

/** One verification request: a member (book fig 45 top row) or an institution (bottom row). */
type Req = { kind: 'member'; user: AdminUser } | { kind: 'inst'; inst: AdminInstitution }
const keyOf = (r: Req) => (r.kind === 'member' ? `m:${r.user.id}` : `i:${r.inst.id}`)
const nameOf = (r: Req) => (r.kind === 'member' ? r.user.name : r.inst.name)
const fieldClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 py-2 text-base'

/** /admin/requests — book figs 45–48: members and institutions waiting for verification; one by one or เลือกหลายรายการ. */
export function RequestsPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const insts = useQuery({ queryKey: ['admin-institutions', 'pending'], queryFn: () => listInstitutionsForAdmin('pending') })
  const members = useQuery({ queryKey: ['admin-verify-queue'], queryFn: () => listVerifyQueue() })
  const [review, setReview] = useState<{ inst: AdminInstitution; action: ReviewAction } | null>(null)
  const [memberAct, setMemberAct] = useState<{ user: AdminUser; approve: boolean } | null>(null)
  const [multi, setMulti] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [summary, setSummary] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)

  const reqs: Req[] = [
    ...(members.data ?? []).map((user): Req => ({ kind: 'member', user })),
    ...(insts.data ?? []).map((inst): Req => ({ kind: 'inst', inst })),
  ]
  const chosen = reqs.filter((r) => picked.has(keyOf(r)))
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['admin-institutions'] }), qc.invalidateQueries({ queryKey: ['admin-verify-queue'] })])
  const toggle = (k: string) => setPicked((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const exitMulti = () => { setMulti(false); setPicked(new Set()) }

  const done = async (r: DialogResult) => { setReview(null); setResult(r); await refresh() }

  const answerMember = async () => {
    if (!memberAct) return
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await manageUser({ action: 'verify', user_id: memberAct.user.id, approve: memberAct.approve })
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setMemberAct(null)
    await done({ ok: true, title: 'ทำการเปลี่ยนสถานะเรียบร้อย', detail: memberAct.user.name })
  }

  /** Book fig 47: one summary, one identity check, then each request in turn (institution approvals are chain transactions). */
  const runBatch = async (approve: boolean) => {
    if (!approve && chosen.some((r) => r.kind === 'inst') && !reason.trim()) return setError('reject_reason_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const failed: string[] = []
    for (const [i, r] of chosen.entries()) {
      setProgress(`${i + 1}/${chosen.length}`)
      const res = r.kind === 'member'
        ? await manageUser({ action: 'verify', user_id: r.user.id, approve })
        : await setInstitutionApproval(r.inst.id, approve, approve ? undefined : reason.trim())
      if (!res.ok) failed.push(nameOf(r))
    }
    setBusy(false)
    setProgress(null)
    setSummary(false)
    setReason('')
    exitMulti()
    await refresh()
    const ok = chosen.length - failed.length
    setResult(failed.length === 0
      ? { ok: true, title: 'ทำการเปลี่ยนสถานะเรียบร้อย', detail: `${approve ? 'ยืนยัน' : 'ปฏิเสธ'} ${ok} รายการ` }
      : { ok: false, code: 'batch_partial', detail: `สำเร็จ ${ok} รายการ ไม่สำเร็จ ${failed.length} รายการ: ${failed.join(', ')}` })
  }

  const loading = insts.isPending || members.isPending
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="คำขอยืนยันสถานะ" lead="ตรวจสอบว่าเป็นสถาบันและสมาชิกที่มีอยู่จริงก่อนยืนยัน"
        actions={reqs.length > 0 && (multi
          ? <><Button onClick={() => (chosen.length ? setSummary(true) : setError('request_selection_required'))}>เสร็จสิ้น{chosen.length ? ` (${chosen.length})` : ''}</Button><Button variant="secondary" onClick={exitMulti}>ยกเลิก</Button></>
          : <Button variant="secondary" onClick={() => { setMulti(true); setError(null) }}>เลือกหลายรายการ</Button>)} />
      {multi && !summary && <FormError code={error} />}
      {loading && <p>กำลังโหลด…</p>}
      {(insts.isError || members.isError) && <FormError code="network_error" />}
      {!loading && reqs.length === 0 && <p className="rounded-lg bg-surface p-6 shadow-card">ไม่มีคำขอที่รอการยืนยัน</p>}
      {reqs.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          {reqs.map((r, n) => {
            const k = keyOf(r)
            const on = picked.has(k)
            return (
              <li key={k} className={`relative flex flex-col overflow-hidden rounded-lg bg-surface shadow-card ${on ? 'ring-2 ring-ink' : ''}`}>
                <span className="relative block aspect-square border-b border-ink">
                  {r.kind === 'member'
                    ? <ProfileCover name={r.user.name} image={r.user.avatar_url} tone={(['brand', 'grey'] as const)[n % 2]} />
                    : <ProfileCover name={r.inst.name} image={r.inst.logo_url} fit="contain" tone="dark" label="สถาบัน" />}
                  {multi && (
                    <input type="checkbox" checked={on} onChange={() => toggle(k)} aria-label={`เลือก ${nameOf(r)}`}
                      className="absolute right-2 top-2 size-6 accent-ink" />
                  )}
                </span>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  <span className="font-medium leading-snug">{nameOf(r)}</span>
                  <span className="text-ink-soft">{r.kind === 'member' ? (r.user.university || r.user.email) : r.inst.address}</span>
                  <span className="text-ink-soft">ส่งเมื่อ {thaiDate(r.kind === 'member' ? r.user.created_at : (r.inst.request?.created_at ?? r.inst.created_at))}</span>
                  {!multi && (
                    <div className="mt-auto flex gap-2 pt-2">
                      <Button className="min-h-11 flex-1 px-3" aria-label={`ยืนยัน ${nameOf(r)}`}
                        onClick={() => (r.kind === 'inst' ? setReview({ inst: r.inst, action: 'approve' }) : setMemberAct({ user: r.user, approve: true }))}>ยืนยัน</Button>
                      <Button variant="secondary" className="min-h-11 flex-1 px-3" aria-label={`ปฏิเสธ ${nameOf(r)}`}
                        onClick={() => (r.kind === 'inst' ? setReview({ inst: r.inst, action: 'reject' }) : setMemberAct({ user: r.user, approve: false }))}>ปฏิเสธ</Button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={memberAct !== null} title={memberAct?.approve ? 'ต้องการยืนยันสถานะสมาชิกหรือไม่' : 'ต้องการปฏิเสธคำขอหรือไม่'} onClose={() => setMemberAct(null)}>
        {memberAct && (
          <>
            <p className="font-medium">{memberAct.user.name}</p>
            <p className="text-ink-soft">{memberAct.approve ? 'สมาชิกจะมีเครื่องหมายผ่านการยืนยันบนการ์ดและโปรไฟล์' : 'คำขอจะออกจากรายการนี้ ยืนยันภายหลังได้จากรายชื่อสมาชิก'}</p>
            <FormError code={error} />
            <div className="flex flex-wrap gap-3">
              <Button loading={busy} onClick={() => void answerMember()}>ยืนยัน</Button>
              <Button variant="secondary" onClick={() => setMemberAct(null)}>ยกเลิก</Button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog open={summary} title={`สรุปรายการที่เลือก ${chosen.length} รายการ`} onClose={() => { if (!busy) setSummary(false) }}>
        <ul className="flex max-h-56 list-disc flex-col gap-1 overflow-y-auto pl-6">
          {chosen.map((r) => <li key={keyOf(r)}>{nameOf(r)} <span className="text-ink-soft">({r.kind === 'member' ? 'สมาชิก' : 'สถาบัน'})</span></li>)}
        </ul>
        {chosen.some((r) => r.kind === 'inst') && (
          <>
            <p className="text-ink-soft">การยืนยันสถาบันบันทึกลงบล็อกเชนทีละแห่ง แห่งละประมาณ 15–40 วินาที</p>
            <label className="flex flex-col gap-1">
              <span className="font-medium">เหตุผล (ต้องกรอกเมื่อปฏิเสธสถาบัน)</span>
              <textarea className={fieldClass} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          </>
        )}
        {progress && <p aria-live="polite" className="font-medium">กำลังดำเนินการ {progress}…</p>}
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy} onClick={() => void runBatch(true)}>ยืนยันทั้งหมด</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void runBatch(false)}>ปฏิเสธทั้งหมด</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setSummary(false)}>ยกเลิก</Button>
        </div>
      </Dialog>

      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => setResult(null)} closeLabel="เรียบร้อย" />
      {dialog}
    </section>
  )
}
