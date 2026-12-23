import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { DocMarkBadge } from '../../components/CertThumb'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { ProfileHero } from '../../components/ProfileHero'
import { PillTabs } from '../../components/ui/PillTabs'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { useOpenItem } from '../../lib/useUrlState'
import { listInstitutionsForAdmin, shortId, type AdminInstitution } from '../../services/admin'
import { getInstitutionDashboard } from '../../services/dashboard'
import { institutionStats } from '../institution/InstitutionInfoPage'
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
  const [review, setReview] = useState<{ inst: AdminInstitution; action: ReviewAction } | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const q = useQuery({ queryKey: ['admin-institutions', filter], queryFn: () => listInstitutionsForAdmin(filter === 'all' ? undefined : filter) })
  const [open, setOpen] = useOpenItem(q.data)

  const done = async (r: DialogResult) => {
    setReview(null)
    setOpen(null)
    setResult(r)
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
  }

  const act = (inst: AdminInstitution, action: ReviewAction) => setReview({ inst, action })

  if (open) return (
    <section className="flex flex-col gap-6">
      <InstitutionDetail inst={open} onAct={(a) => act(open, a)} />
      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      {dialog}
    </section>
  )

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="รายชื่อสถาบัน" />
      <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className="min-h-11 rounded-full border border-field px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:bg-primary aria-pressed:text-on-primary">
            {f === 'all' ? 'ทั้งหมด' : INST_STATUS_LABEL[f]}
          </button>
        ))}
      </div>
      {q.isPending && <SkeletonRows />}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <EmptyState title="ไม่มีสถาบันในสถานะนี้" />}
      {q.data && q.data.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4">
          {q.data.map((i) => (
            <li key={i.id}>
              {/* Compact row (D-077): a small logo beside the name, so a phone shows several institutions per screen. */}
              <button type="button" onClick={() => setOpen(i)} aria-label={`ดูข้อมูล ${i.name}`}
                className="flex w-full items-center gap-4 rounded-lg bg-paper p-3 text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                <span className="relative block size-20 shrink-0 overflow-hidden rounded-md border border-field">
                  <ProfileCover small name={i.name} image={i.logo_url} fit="contain" tone="dark" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium leading-snug">{i.name}</span>
                  <span className="text-ink-soft tabular">ID : {shortId(i.id)}</span>
                  <span className="inline-flex items-center gap-1.5 text-ink-soft">
                    {i.status === 'approved' && <DocMarkBadge mark="ok" />}{adminStatusLabel(i)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => setResult(null)} closeLabel="เรียบร้อย" />
      {dialog}
    </section>
  )
}

type DetailTab = 'info' | 'status'

/** Institution detail for staff (D-075): the same header card + side tabs as ข้อมูลส่วนตัว / ข้อมูลสถาบัน, read-only,
 * with the status actions in the header. Replaces the book's detail pop-up (figs 38–40), same facts and actions. */
function InstitutionDetail({ inst, onAct }: { inst: AdminInstitution; onAct: (a: ReviewAction) => void }) {
  const [tab, setTab] = useState<DetailTab>('info')
  const dash = useQuery({ queryKey: ['inst-dashboard', inst.id], queryFn: () => getInstitutionDashboard(inst.id) })
  const panel = (key: DetailTab) => ({
    role: 'tabpanel', id: `inst-detail-panel-${key}`, 'aria-labelledby': `inst-detail-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    className: 'flex flex-col gap-4',
  }) as const
  return (
    <>
      <ProfileHero logo name={inst.name} avatarUrl={inst.logo_url}
        status={<span className="inline-flex items-center gap-2">{inst.status === 'approved' && <DocMarkBadge mark="ok" />}{adminStatusLabel(inst)}</span>}
        facts={[`ID : ${shortId(inst.id)}`, inst.address]} skills={[]}
        actions={<>
          {needsChainApproval(inst) && <Button onClick={() => onAct('approve')}>ยืนยันสถานะ</Button>}
          {inst.status === 'approved'
            ? <Button className="bg-void text-on-void hover:bg-void" onClick={() => onAct('suspend')}>ยกเลิกสถานะ</Button>
            : <Button onClick={() => onAct('approve')}>ยืนยันสถานะ</Button>}
        </>}
        stats={institutionStats(dash.data)} />
      {/* Blocks issuing, so it stays in view whichever tab is open. */}
      {needsChainApproval(inst) && (
        <p role="status" className="rounded-md border border-field bg-paper px-4 py-3 leading-relaxed">
          สถาบันนี้ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน จึงออกเกียรติบัตรไม่ได้ กด "ยืนยันสถานะ" เพื่อให้สิทธิ์
        </p>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของข้อมูลสถาบัน" idPrefix="inst-detail" value={tab} onChange={setTab}
          tabs={[{ key: 'info', label: 'ข้อมูลสถาบัน' }, { key: 'status', label: 'สถานะการยืนยัน' }]} />
        <div className="flex flex-col gap-6 rounded-lg bg-paper p-4 shadow-card sm:p-6">
          <div {...panel('info')}>
            <h2 className="font-display text-xl">ข้อมูลสถาบัน</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              <dt className="font-medium">ID</dt><dd className="tabular">{shortId(inst.id)}</dd>
              <dt className="font-medium">ที่อยู่</dt><dd>{inst.address}</dd>
              <dt className="font-medium">อีเมล</dt><dd className="break-all">{inst.contact_email ?? '—'}</dd>
              <dt className="font-medium">เว็บไซต์</dt><dd className="break-all">{inst.website ? <a href={inst.website} target="_blank" rel="noreferrer" className="underline">{inst.website}</a> : '—'}</dd>
              <dt className="font-medium">ลงทะเบียนเมื่อ</dt><dd>{thaiDate(inst.created_at)}</dd>
            </dl>
          </div>
          <div {...panel('status')}>
            <h2 className="font-display text-xl">สถานะการยืนยัน</h2>
            <p className="inline-flex items-center gap-2 text-lg">{inst.status === 'approved' && <DocMarkBadge mark="ok" />}{adminStatusLabel(inst)}</p>
          </div>
        </div>
      </div>
    </>
  )
}
