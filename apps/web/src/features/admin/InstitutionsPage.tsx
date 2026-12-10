import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { DocMarkBadge } from '../../components/CertThumb'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { listInstitutionsForAdmin, shortId, type AdminInstitution } from '../../services/admin'
import type { InstStatus } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { ReviewDialog, type ReviewAction } from './ReviewDialog'
import { adminStatusLabel } from './status'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'

const FILTERS: (InstStatus | 'all')[] = ['all', 'approved', 'pending', 'suspended']
/** Approved in the database but never registered on chain: approving again sets the address and calls approveIssuer. */
const needsChainApproval = (i: AdminInstitution) => i.status === 'approved' && i.wallet_address === null

/** /admin/institutions — book figs 37–40: institutions as cards (ID), detail with address and status, ยกเลิกสถานะ with confirmation. */
export function InstitutionsPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [filter, setFilter] = useState<InstStatus | 'all'>('all')
  const [open, setOpen] = useState<AdminInstitution | null>(null)
  const [review, setReview] = useState<{ inst: AdminInstitution; action: ReviewAction } | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const q = useQuery({ queryKey: ['admin-institutions', filter], queryFn: () => listInstitutionsForAdmin(filter === 'all' ? undefined : filter) })

  const done = async (r: DialogResult) => {
    setReview(null)
    setOpen(null)
    setResult(r)
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="รายชื่อสถาบัน" />
      <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className="min-h-11 rounded-md border border-ink px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:bg-ink aria-pressed:text-on-dark">
            {f === 'all' ? 'ทั้งหมด' : INST_STATUS_LABEL[f]}
          </button>
        ))}
      </div>
      {q.isPending && <SkeletonRows />}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <EmptyState title="ไม่มีสถาบันในสถานะนี้" />}
      {q.data && q.data.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-4">
          {q.data.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => setOpen(i)} aria-label={`ดูข้อมูล ${i.name}`}
                className="flex w-full flex-col overflow-hidden rounded-lg bg-surface text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                <span className="relative block aspect-square border-b border-ink">
                  <ProfileCover name={i.name} image={i.logo_url} fit="contain" tone="dark" />
                  {i.status === 'approved' && <span className="absolute right-2 top-2"><DocMarkBadge mark="ok" /></span>}
                </span>
                <span className="flex flex-col gap-0.5 p-3">
                  <span className="font-medium leading-snug">{i.name}</span>
                  <span className="text-ink-soft tabular">ID : {shortId(i.id)}</span>
                  <span className="text-ink-soft">{adminStatusLabel(i)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open !== null} title={open?.name ?? ''} onClose={() => setOpen(null)}>
        {open && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start gap-5">
              <span className="block size-28 shrink-0 overflow-hidden rounded-lg border border-ink"><ProfileCover name={open.name} image={open.logo_url} fit="contain" tone="dark" /></span>
              <dl className="grid min-w-0 flex-1 gap-1">
                <dt className="font-medium">ID</dt><dd className="tabular">{shortId(open.id)}</dd>
                <dt className="font-medium">ที่อยู่</dt><dd>{open.address}</dd>
              </dl>
            </div>
            <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              <dt className="font-medium">อีเมล</dt><dd className="break-all">{open.contact_email ?? '—'}</dd>
              <dt className="font-medium">เว็บไซต์</dt><dd className="break-all">{open.website ? <a href={open.website} target="_blank" rel="noreferrer" className="underline">{open.website}</a> : '—'}</dd>
              <dt className="font-medium">ลงทะเบียนเมื่อ</dt><dd>{thaiDate(open.created_at)}</dd>
              <dt className="font-medium">สถานะ</dt><dd className="inline-flex items-center gap-2">{open.status === 'approved' && <DocMarkBadge mark="ok" />}{adminStatusLabel(open)}</dd>
            </dl>
            {needsChainApproval(open) && (
              <p role="status" className="rounded-md border border-ink bg-paper px-4 py-3 leading-relaxed">
                สถาบันนี้ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน จึงออกเกียรติบัตรไม่ได้ กด "ยืนยันสถานะ" เพื่อให้สิทธิ์
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {needsChainApproval(open) && <Button onClick={() => { setReview({ inst: open, action: 'approve' }); setOpen(null) }}>ยืนยันสถานะ</Button>}
              {open.status === 'approved'
                ? <Button className="bg-void text-on-dark hover:bg-void" onClick={() => { setReview({ inst: open, action: 'suspend' }); setOpen(null) }}>ยกเลิกสถานะ</Button>
                : <Button onClick={() => { setReview({ inst: open, action: 'approve' }); setOpen(null) }}>ยืนยันสถานะ</Button>}
              <Button variant="secondary" onClick={() => setOpen(null)}>ปิด</Button>
            </div>
          </div>
        )}
      </Dialog>
      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => setResult(null)} closeLabel="เรียบร้อย" />
      {dialog}
    </section>
  )
}
