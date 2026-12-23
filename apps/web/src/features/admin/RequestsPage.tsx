import { Img } from '../../components/ui/Img'
import { useUrlState } from '../../lib/useUrlState'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { CertThumb } from '../../components/CertThumb'
import { anchorFile, listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, type ReviewOutcome, setInstitutionApproval, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { useReauth } from '../auth/useReauth'
import { ReviewDialog, type ReviewAction } from './ReviewDialog'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'

/** One verification request: a member (book fig 45 top row) or an institution (bottom row). */
type Req = { kind: 'member'; user: AdminUser } | { kind: 'inst'; inst: AdminInstitution } | { kind: 'doc'; doc: ReviewItem }
type Tab = 'all' | Req['kind']
const keyOf = (r: Req) => (r.kind === 'member' ? `m:${r.user.id}` : r.kind === 'inst' ? `i:${r.inst.id}` : `d:${r.doc.id}`)
const nameOf = (r: Req) => (r.kind === 'member' ? r.user.name : r.kind === 'inst' ? r.inst.name : r.doc.title || 'ไฟล์ไม่มีชื่อ')
const KIND_LABEL: Record<Req['kind'], string> = { member: 'สมาชิก', inst: 'สถาบัน', doc: 'เอกสาร' }
const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 py-2 text-base'

/** /admin/requests — book figs 45–48: members and institutions waiting for verification; one by one or เลือกหลายรายการ. */
export function RequestsPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const insts = useQuery({ queryKey: ['admin-institutions', 'pending'], queryFn: () => listInstitutionsForAdmin('pending') })
  const members = useQuery({ queryKey: ['admin-verify-queue'], queryFn: () => listVerifyQueue() })
  const docs = useQuery({ queryKey: ['admin-review-queue'], queryFn: () => listReviewQueue() })
  const [tab, setTab] = useUrlState<Tab>('tab', 'all', ['all', 'member', 'inst', 'doc'])
  const [preview, setPreview] = useState<ReviewItem | null>(null)
  const [docAct, setDocAct] = useState<{ doc: ReviewItem; approve: boolean } | null>(null)
  const [note, setNote] = useState('')
  const [retryDoc, setRetryDoc] = useState<string | null>(null)
  /** D-047: approving anchors the file (IPFS + chain); the dialog says what happened on chain. */
  const outcome = (name: string, r: ReviewOutcome): DialogResult => {
    if (r.review_status === 'rejected') return { ok: true, title: 'ทำการเปลี่ยนสถานะเรียบร้อย', detail: `${name} ไม่ผ่านการตรวจสอบ` }
    if (r.anchor) {
      setRetryDoc(null)
      return { ok: true, title: 'บันทึกบนบล็อกเชนเรียบร้อย', detail: `${name} ผ่านการตรวจสอบ เก็บไฟล์บน IPFS แล้ว รหัสตรวจสอบ ${r.anchor.doc_hash.slice(0, 16)}…` }
    }
    setRetryDoc(r.id)
    return { ok: false, code: r.anchor_error === 'chain_pending' ? 'chain_pending' : 'anchor_failed', detail: `${name} ผ่านการตรวจสอบแล้ว แต่ยังบันทึกลงบล็อกเชนไม่สำเร็จ` }
  }
  const retryAnchor = async () => {
    if (!retryDoc) return
    setResult(null)
    setBusy(true)
    const r = await anchorFile(retryDoc)
    setBusy(false)
    setResult(r.ok ? outcome('เอกสาร', r.data) : { ok: false, code: r.code })
  }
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
    ...(docs.data ?? []).map((doc): Req => ({ kind: 'doc', doc })),
  ]
  const shown = tab === 'all' ? reqs : reqs.filter((r) => r.kind === tab)
  const countOf = (t: Tab) => (t === 'all' ? reqs.length : reqs.filter((r) => r.kind === t).length)
  const chosen = shown.filter((r) => picked.has(keyOf(r)))
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['admin-institutions'] }), qc.invalidateQueries({ queryKey: ['admin-verify-queue'] }), qc.invalidateQueries({ queryKey: ['admin-review-queue'] }),
  ])

  const answerDoc = async () => {
    if (!docAct) return
    if (!docAct.approve && !note.trim()) return setError('reject_reason_required')
    setError(null)
    setBusy(true)
    const r = await reviewFile(docAct.doc.id, docAct.approve, docAct.approve ? undefined : note.trim())
    setBusy(false)
    if (!r.ok) return setError(r.code)
    const name = docAct.doc.title || 'ไฟล์'
    setDocAct(null)
    setNote('')
    await done(outcome(name, r.data))
  }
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
    if (!approve && chosen.some((r) => r.kind !== 'member') && !reason.trim()) return setError('reject_reason_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const failed: string[] = []
    for (const [i, r] of chosen.entries()) {
      setProgress(`${i + 1}/${chosen.length}`)
      const res = r.kind === 'member'
        ? await manageUser({ action: 'verify', user_id: r.user.id, approve })
        : r.kind === 'doc'
          ? await reviewFile(r.doc.id, approve, approve ? undefined : reason.trim())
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

  const loading = insts.isPending || members.isPending || docs.isPending
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="คำขอยืนยันสถานะ" lead="ตรวจสอบสมาชิก สถาบัน และเอกสารที่ผู้ใช้อัปโหลดว่ามีอยู่จริงก่อนยืนยัน"
        actions={reqs.length > 0 && (multi
          ? <><Button onClick={() => (chosen.length ? setSummary(true) : setError('request_selection_required'))}>เสร็จสิ้น{chosen.length ? ` (${chosen.length})` : ''}</Button><Button variant="secondary" onClick={exitMulti}>ยกเลิก</Button></>
          : <Button variant="secondary" onClick={() => { setMulti(true); setError(null) }}>เลือกหลายรายการ</Button>)} />
      {multi && !summary && <FormError code={error} />}
      {loading && <SkeletonRows />}
      <div role="tablist" aria-label="ประเภทคำขอ" className="flex flex-wrap gap-2">
        {(['all', 'member', 'inst', 'doc'] as Tab[]).map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setPicked(new Set()) }}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-field px-4 font-medium transition-colors duration-150 hover:bg-surface aria-selected:bg-primary aria-selected:text-on-primary">
            {t === 'all' ? 'ทั้งหมด' : KIND_LABEL[t]}
            <span className={`rounded-sm px-1.5 tabular ${countOf(t) > 0 ? 'bg-brand text-ink' : 'bg-surface-sunk text-ink-soft'}`}>{countOf(t)}</span>
          </button>
        ))}
      </div>
      {(insts.isError || members.isError || docs.isError) && <FormError code="network_error" />}
      {!loading && shown.length === 0 && <EmptyState title={tab === 'all' ? 'ไม่มีคำขอที่รอการยืนยัน' : `ไม่มีคำขอประเภท${KIND_LABEL[tab]}ที่รอการยืนยัน`} />}
      {shown.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-4">
          {shown.map((r, n) => {
            const k = keyOf(r)
            const on = picked.has(k)
            return (
              // Compact row (D-077): thumbnail beside the facts and actions, so a phone shows more than one request per screen.
              <li key={k} className={`relative flex gap-4 rounded-lg bg-paper p-3 shadow-card ${on ? 'ring-2 ring-ink' : ''}`}>
                <span className="relative block size-20 shrink-0 sm:size-24 overflow-hidden rounded-md border border-field">
                  {r.kind === 'member'
                    ? <ProfileCover small name={r.user.name} image={r.user.avatar_url} tone={(['brand', 'grey'] as const)[n % 2]} />
                    : r.kind === 'inst'
                      ? <ProfileCover small name={r.inst.name} image={r.inst.logo_url} fit="contain" tone="dark" />
                      : (
                        <button type="button" onClick={() => setPreview(r.doc)} aria-label={`ดูไฟล์ ${nameOf(r)}`} className="block size-full">
                          {r.doc.url && r.doc.mime_type?.startsWith('image/')
                            ? <Img src={r.doc.url} alt="" width={160} height={120} className="size-full object-cover" />
                            : <CertThumb mime={r.doc.mime_type} status={null} mark="unknown" className="size-full rounded-none border-0" />}
                        </button>
                      )}
                  {multi && (
                    <input type="checkbox" checked={on} onChange={() => toggle(k)} aria-label={`เลือก ${nameOf(r)}`}
                      className="absolute right-1.5 top-1.5 size-6 accent-ink" />
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="w-fit rounded-sm border border-field px-2 font-medium">{KIND_LABEL[r.kind]}</span>
                  <span className="font-medium leading-snug">{nameOf(r)}</span>
                  <span className="text-ink-soft">{r.kind === 'member' ? (r.user.university || r.user.email) : r.kind === 'inst' ? r.inst.address : `อัปโหลดโดย ${r.doc.owner_name}`}</span>
                  <span className="text-ink-soft">ส่งเมื่อ {thaiDate(r.kind === 'member' ? r.user.created_at : r.kind === 'inst' ? (r.inst.request?.created_at ?? r.inst.created_at) : r.doc.created_at)}</span>
                  {!multi && (
                    <div className="mt-auto flex gap-2 pt-2">
                      <Button className="min-h-11 flex-1 px-3!" aria-label={`ยืนยัน ${nameOf(r)}`}
                        onClick={() => (r.kind === 'inst' ? setReview({ inst: r.inst, action: 'approve' }) : r.kind === 'doc' ? setDocAct({ doc: r.doc, approve: true }) : setMemberAct({ user: r.user, approve: true }))}>ยืนยัน</Button>
                      <Button variant="secondary" className="min-h-11 flex-1 px-3!" aria-label={`ปฏิเสธ ${nameOf(r)}`}
                        onClick={() => (r.kind === 'inst' ? setReview({ inst: r.inst, action: 'reject' }) : r.kind === 'doc' ? setDocAct({ doc: r.doc, approve: false }) : setMemberAct({ user: r.user, approve: false }))}>ปฏิเสธ</Button>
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
          {chosen.map((r) => <li key={keyOf(r)}>{nameOf(r)} <span className="text-ink-soft">({KIND_LABEL[r.kind]})</span></li>)}
        </ul>
        {chosen.some((r) => r.kind !== 'member') && (
          <>
            {chosen.some((r) => r.kind === 'inst') && <p className="text-ink-soft">การยืนยันสถาบันบันทึกลงบล็อกเชนทีละแห่ง แห่งละประมาณ 15–40 วินาที</p>}
            <label className="flex flex-col gap-1">
              <span className="font-medium">เหตุผล (ต้องกรอกเมื่อปฏิเสธสถาบันหรือเอกสาร)</span>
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

      <Dialog open={preview !== null} title={preview?.title || 'ไฟล์'} onClose={() => setPreview(null)}>
        {preview && (
          <div className="flex flex-col gap-4">
            <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-md border border-field bg-surface-sunk">
              {!preview.url ? <p className="p-6 text-ink-soft">เปิดไฟล์ไม่ได้ ไฟล์อาจถูกลบไปแล้ว</p>
                : preview.mime_type?.startsWith('image/') ? <img src={preview.url} alt={preview.title ?? ''} className="size-full object-contain" />
                  : <iframe src={preview.url} title={preview.title ?? 'ไฟล์'} className="size-full bg-paper" />}
            </div>
            <p className="text-ink-soft">อัปโหลดโดย {preview.owner_name} · {thaiDate(preview.created_at)} · {Math.max(1, Math.round(preview.size_bytes / 1024))} KB</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => { setDocAct({ doc: preview, approve: true }); setPreview(null) }}>ยืนยัน</Button>
              <Button variant="secondary" onClick={() => { setDocAct({ doc: preview, approve: false }); setPreview(null) }}>ปฏิเสธ</Button>
              {preview.url && <a href={preview.url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center px-2 font-medium underline">เปิดในแท็บใหม่</a>}
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={docAct !== null} title={docAct?.approve ? 'ต้องการยืนยันเอกสารนี้หรือไม่' : 'ต้องการปฏิเสธเอกสารนี้หรือไม่'} onClose={() => { setDocAct(null); setNote('') }}>
        {docAct && (
          <>
            <p className="font-medium">{docAct.doc.title || 'ไฟล์'} <span className="font-normal text-ink-soft">ของ {docAct.doc.owner_name}</span></p>
            <p className="text-ink-soft">{docAct.approve ? 'เจ้าของจะเห็นเครื่องหมายผ่านการตรวจสอบพร้อมชื่อผู้ยืนยัน' : 'เจ้าของจะเห็นว่าไม่ผ่านการตรวจสอบพร้อมเหตุผลนี้'}</p>
            {docAct.approve && <p className="text-ink-soft">ระบบจะเก็บไฟล์บน IPFS สร้างรหัสตรวจสอบ (SHA-256) แล้วบันทึกลงบล็อกเชน ใช้ค่าแก๊สจากกระเป๋าระบบ ประมาณ 15–60 วินาที กรุณาอย่าปิดหน้านี้</p>}
            {busy && docAct.approve && <p aria-live="polite" className="font-medium">กำลังบันทึกลงบล็อกเชน…</p>}
            {!docAct.approve && (
              <label className="flex flex-col gap-1">
                <span className="font-medium">เหตุผล</span>
                <textarea className={fieldClass} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            )}
            <FormError code={error} />
            <div className="flex flex-wrap gap-3">
              <Button loading={busy} onClick={() => void answerDoc()}>ยืนยัน</Button>
              <Button variant="secondary" onClick={() => { setDocAct(null); setNote('') }}>ยกเลิก</Button>
            </div>
          </>
        )}
      </Dialog>

      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => { setResult(null); setRetryDoc(null) }} closeLabel="เรียบร้อย" retry={retryDoc && !busy ? () => void retryAnchor() : undefined} />
      {dialog}
    </section>
  )
}
