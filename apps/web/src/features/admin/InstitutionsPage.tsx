import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { listInstitutionsForAdmin, type AdminInstitution } from '../../services/admin'
import type { InstStatus } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { ReviewDialog, type ReviewAction } from './ReviewDialog'
import { adminStatusLabel } from './status'

const FILTERS: (InstStatus | 'all')[] = ['all', 'approved', 'pending', 'suspended']

/** /admin/institutions — every institution, filter by status; suspend an approved one or approve again. */
export function InstitutionsPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [filter, setFilter] = useState<InstStatus | 'all'>('all')
  const [review, setReview] = useState<{ inst: AdminInstitution; action: ReviewAction } | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const q = useQuery({ queryKey: ['admin-institutions', filter], queryFn: () => listInstitutionsForAdmin(filter === 'all' ? undefined : filter) })

  const done = async (r: DialogResult) => {
    setReview(null)
    setResult(r)
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">สถาบัน</h1>
      <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className="min-h-11 rounded-md border border-rule px-3 aria-pressed:border-ink aria-pressed:bg-surface-sunk aria-pressed:font-semibold"
          >
            {f === 'all' ? 'ทั้งหมด' : INST_STATUS_LABEL[f]}
          </button>
        ))}
      </div>
      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <p>ไม่มีสถาบันในสถานะนี้</p>}
      {q.data && q.data.length > 0 && (
        <div role="region" aria-labelledby="institutions-caption" tabIndex={0} className="overflow-x-auto rounded-lg bg-surface shadow-card">
          <table className="w-full min-w-[36rem] text-left">
            <caption id="institutions-caption" className="sr-only">สถาบัน</caption>
            <thead className="border-b border-rule">
              <tr><th scope="col" className="p-3">สถาบัน</th><th scope="col" className="p-3">ลงทะเบียนเมื่อ</th><th scope="col" className="p-3">สถานะ</th><th scope="col" className="p-3"><span className="sr-only">การทำรายการ</span></th></tr>
            </thead>
            <tbody>
              {q.data.map((i) => (
                <tr key={i.id} className="border-b border-rule last:border-0">
                  <td className="p-3">{i.name}<br /><span className="text-sm text-ink-soft">{i.contact_email}</span></td>
                  <td className="whitespace-nowrap p-3">{thaiDate(i.created_at)}</td>
                  <td className="whitespace-nowrap p-3">{adminStatusLabel(i)}</td>
                  <td className="p-3">
                    {i.status === 'approved' && <Button variant="secondary" onClick={() => setReview({ inst: i, action: 'suspend' })}>ระงับสถาบัน</Button>}
                    {i.status !== 'approved' && <Button variant="secondary" onClick={() => setReview({ inst: i, action: 'approve' })}>อนุมัติสถาบัน</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </section>
  )
}
