import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { thaiDate } from '../../lib/format'
import { listInstitutionsForAdmin, type AdminInstitution } from '../../services/admin'
import { useReauth } from '../auth/useReauth'
import { ReviewDialog, type ReviewAction } from './ReviewDialog'

/** /admin/requests — institutions waiting for approval (PROJECT_PLAN §8 admin). */
export function RequestsPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [review, setReview] = useState<{ inst: AdminInstitution; action: ReviewAction } | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const q = useQuery({ queryKey: ['admin-institutions', 'pending'], queryFn: () => listInstitutionsForAdmin('pending') })

  const done = async (r: DialogResult) => {
    setReview(null)
    setResult(r)
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">คำขออนุมัติสถาบัน</h1>
      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <p>ไม่มีคำขอที่รออนุมัติ</p>}
      <ul className="flex flex-col gap-3">
        {q.data?.map((i) => (
          <li key={i.id} className="flex flex-col gap-3 rounded-lg bg-surface p-5 shadow-card">
            <div>
              <h2 className="font-display text-xl">{i.name}</h2>
              <p className="text-sm text-ink-soft">ส่งคำขอเมื่อ {thaiDate(i.request?.created_at ?? i.created_at)}</p>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <div><dt className="text-sm text-ink-soft">ที่อยู่</dt><dd>{i.address}</dd></div>
              <div><dt className="text-sm text-ink-soft">อีเมลติดต่อ</dt><dd className="break-all">{i.contact_email ?? '—'}</dd></div>
              <div>
                <dt className="text-sm text-ink-soft">เว็บไซต์</dt>
                <dd className="break-all">{i.website ? <a href={i.website} target="_blank" rel="noreferrer" className="underline">{i.website}</a> : '—'}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setReview({ inst: i, action: 'approve' })}>อนุมัติสถาบัน</Button>
              <Button variant="secondary" onClick={() => setReview({ inst: i, action: 'reject' })}>ไม่อนุมัติสถาบัน</Button>
            </div>
          </li>
        ))}
      </ul>
      <ReviewDialog inst={review?.inst ?? null} action={review?.action ?? 'approve'} onClose={() => setReview(null)} onDone={done} ensure={ensure} />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </section>
  )
}
