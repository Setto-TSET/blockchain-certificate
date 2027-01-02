import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PersonCard, PersonDialog } from '../../components/PersonCard'
import { listInstitutionPeople, type Person } from '../../services/people'
import { SearchForm } from '../../components/ui/SearchForm'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { wasRefused } from '../../lib/labels'
import { getInstitutionDashboard } from '../../services/dashboard'
import { useAuth } from '../auth/useAuth'
import { SkeletonDashboard, SkeletonRows } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'

/** /institution/:instId/dashboard — book fig 15: the institution's students as cards (detail popup, fig 16), plus certificate counts. */
export function InstitutionDashboardPage() {
  const { instId = '' } = useParams()
  const { memberships } = useAuth()
  const role = memberships.find((m) => m.institution_id === instId)?.member_role
  const canIssue = role === 'owner' || role === 'admin' || role === 'issuer'
  const isAdmin = role === 'owner' || role === 'admin'
  const q = useQuery({ queryKey: ['inst-dashboard', instId], queryFn: () => getInstitutionDashboard(instId), enabled: Boolean(instId) })
  const people = useQuery({ queryKey: ['inst-people', instId], queryFn: () => listInstitutionPeople(instId), enabled: Boolean(instId) && canIssue })
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<Person | null>(null)

  if (q.isPending) return <SkeletonDashboard />
  if (q.isError) return <FormError code="network_error" />
  const d = q.data

  return (
    <section className="flex flex-col gap-8">
      <PageHeader
        title="ภาพรวม"
        lead={d.name}
        actions={canIssue && d.status === 'approved' ? (
          <Link to="../certificates/issue" relative="path" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">ออกเกียรติบัตร</Link>
        ) : undefined}
      />

      {d.status !== 'approved' && (
        <div role="status" className="rounded-lg border-2 border-dashed border-amber bg-paper p-5">
          <p className="font-medium">{d.status === 'pending' ? 'สถาบันนี้รอการยืนยันสถานะ' : wasRefused(d) ? 'เจ้าหน้าที่ระบบไม่อนุมัติสถาบันนี้' : 'สถาบันนี้ถูกยกเลิกสถานะ'}</p>
          <p className="text-ink-soft">{d.status === 'pending' ? 'ยังออกเกียรติบัตรไม่ได้จนกว่าเจ้าหน้าที่ระบบจะยืนยันสถานะ' : wasRefused(d) ? 'ออกเกียรติบัตรไม่ได้ เหตุผลอยู่ในอีเมลที่ระบบส่งถึงผู้ดูแลสถาบัน' : 'ออกเกียรติบัตรไม่ได้ในระหว่างนี้ ติดต่อเจ้าหน้าที่ระบบเพื่อสอบถามเหตุผล'}</p>
        </div>
      )}

      {/* Counts first: a failed upload is the thing staff must act on (D-061 R4). */}
      {role === 'member' ? (
        <p className="rounded-lg bg-paper p-5 shadow-card">สมาชิกทั่วไปไม่เห็นจำนวนเกียรติบัตรของสถาบัน เกียรติบัตรที่คุณได้รับอยู่ใน<Link to="/me/documents" className="font-medium underline">แฟ้มสะสมผลงาน</Link></p>
      ) : <section aria-label="สรุปเกียรติบัตร" className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <StatCard label="เกียรติบัตรที่มีผล" value={d.certs.verified} note={canIssue && !isAdmin ? 'เฉพาะใบที่คุณออก' : undefined} />
        <StatCard label="ถูกเพิกถอน" value={d.certs.revoked} />
        <StatCard label="กำลังบันทึกลงบล็อกเชน" value={d.certs.pending} />
        <StatCard alert={d.certs.failed > 0} label="บันทึกไม่สำเร็จ" value={d.certs.failed} note={d.certs.failed > 0 && canIssue ? <Link to="../certificates?status=failed" relative="path" className="underline">ดูใบที่บันทึกไม่สำเร็จ</Link> : undefined} />
      </section>}

      {canIssue && (
        <section aria-labelledby="inst-people" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="inst-people" className="text-[1.625rem]">นักเรียน</h2>
            <SearchForm label="ค้นหานักเรียน" placeholder="ชื่อนักเรียน" onSearch={setSearch} />
          </div>
          {people.isPending && <SkeletonRows />}
          {people.isError && <FormError code="network_error" />}
          {people.data && (() => {
            const shown = (people.data ?? []).filter((p) => !search || p.name.includes(search) || (p.university ?? '').includes(search))
            if (shown.length === 0) return <EmptyState title={search ? `ไม่พบนักเรียนที่ตรงกับ “${search}”` : 'ยังไม่มีนักเรียนในสถาบันนี้ เมื่อออกเกียรติบัตรให้นักเรียนหรือมีสมาชิกเข้าร่วม จะแสดงที่นี่'} />
            return (
              <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-4">
                {shown.map((p) => <li key={p.user_id}><PersonCard person={p} caption={p.university ?? `${p.docs.length} เอกสาร`} onOpen={() => setOpen(p)} /></li>)}
              </ul>
            )
          })()}
        </section>
      )}

      <PersonDialog person={open} onClose={() => setOpen(null)} />
    </section>
  )
}
