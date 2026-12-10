import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ProfileCover } from '../../components/ProfileCover'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { listJoinRequests, manageMember, type JoinRequest } from '../../services/members'
import { EmptyState } from '../../components/ui/EmptyState'

const matches = (r: JoinRequest, q: string) => {
  const s = q.trim().toLowerCase()
  return !s || [r.name, r.email, r.university ?? ''].some((v) => v.toLowerCase().includes(s))
}

/**
 * /institution/:instId/requests (owner/admin, D-051): people who asked to join. Approving makes them members
 * (and vouches for them, D-045); until then they stay general users. Roles are set afterwards in สมาชิก.
 */
export function JoinRequestsPage() {
  const { instId = '' } = useParams()
  const qc = useQueryClient()
  const list = useQuery({ queryKey: ['join-requests', instId], queryFn: () => listJoinRequests(instId) })
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const setQ = (v: string) => setParams(v ? { q: v } : {}, { replace: true })
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState<JoinRequest[] | null>(null)

  const shown = (list.data ?? []).filter((r) => matches(r, q))
  const pickedRows = shown.filter((r) => picked.has(r.user_id))
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const decide = async (rows: JoinRequest[], action: 'approve' | 'reject') => {
    setBusy(true)
    let ok = 0
    let lastError: string | null = null
    for (const r of rows) {
      const res = await manageMember({ institution_id: instId, user_id: r.user_id, action })
      if (res.ok) ok += 1
      else lastError = res.code
    }
    setBusy(false)
    setRejecting(null)
    setPicked(new Set())
    const verb = action === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'
    notifyResult(
      lastError && ok === 0 ? { ok: false, code: lastError } : { ok: true, data: undefined },
      rows.length === 1 ? `${verb}คำขอของ ${rows[0]!.name} แล้ว` : `${verb}คำขอแล้ว ${ok} จาก ${rows.length} รายการ`,
    )
    await qc.invalidateQueries({ queryKey: ['join-requests', instId] })
    await qc.invalidateQueries({ queryKey: ['members', instId] })
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="คำขอเข้าร่วมสถาบัน"
        lead={<>ผู้ใช้ที่ขอเข้าร่วมสถาบันนี้ ยืนยันแล้วจะเป็นสมาชิกของสถาบัน (และได้ติ๊กยืนยันโดยสถาบัน) แล้วกำหนดบทบาท เช่น ผู้มีสิทธิ์ออกเกียรติบัตร ได้ที่เมนู <Link to="../members" relative="path" className="underline">สมาชิก</Link></>} />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <TextField label="ค้นหาคำขอ" type="search" placeholder="ชื่อ อีเมล หรือมหาวิทยาลัย" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {pickedRows.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} onClick={() => void decide(pickedRows, 'approve')}>ยืนยันที่เลือก ({pickedRows.length})</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setRejecting(pickedRows)}>ปฏิเสธที่เลือก</Button>
          </div>
        )}
      </div>

      {list.isPending && <SkeletonCards gridClass="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4" aspect="aspect-square" framed />}
      {list.isError && <FormError code="network_error" />}
      {list.data?.length === 0 && <EmptyState title="ยังไม่มีคำขอเข้าร่วมสถาบัน" />}
      {list.data && list.data.length > 0 && shown.length === 0 && <EmptyState title={<>ไม่พบคำขอที่ตรงกับ “{q}”</>} />}

      {shown.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          {shown.map((r) => (
            <li key={r.user_id} className="flex flex-col overflow-hidden rounded-lg bg-surface shadow-card">
              <label className="relative block aspect-square w-full cursor-pointer overflow-hidden border-b border-ink">
                <ProfileCover name={r.name} image={r.avatar_url} />
                <input type="checkbox" checked={picked.has(r.user_id)} onChange={() => toggle(r.user_id)} aria-label={`เลือก ${r.name}`}
                  className="absolute left-3 top-3 size-6 accent-ink" />
              </label>
              <div className="flex flex-1 flex-col gap-1 p-4">
                <span className="font-medium leading-snug">{r.name || '—'}</span>
                <span className="break-all text-ink-soft">{r.email}</span>
                {r.university && <span className="text-ink-soft">{r.university}</span>}
                <VerifiedStatus verified={Boolean(r.verified_at)} by={r.verified_by_label} at={r.verified_at} />
                <span className="text-ink-soft">ขอเมื่อ {thaiDate(r.requested_at)}</span>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <Button disabled={busy} onClick={() => void decide([r], 'approve')}>ยืนยัน</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => setRejecting([r])}>ปฏิเสธ</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={rejecting !== null} title="ปฏิเสธคำขอเข้าร่วมหรือไม่" onClose={() => setRejecting(null)}>
        {rejecting && (
          <div className="flex flex-col gap-4">
            <p>{rejecting.length === 1 ? rejecting[0]!.name : `${rejecting.length} คน`} จะยังเป็นผู้ใช้ทั่วไป และส่งคำขอใหม่ได้ภายหลัง</p>
            <div className="flex flex-wrap gap-3">
              <Button loading={busy} onClick={() => void decide(rejecting, 'reject')}>ปฏิเสธ</Button>
              <Button variant="secondary" onClick={() => setRejecting(null)}>ยกเลิก</Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  )
}
