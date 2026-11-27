import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { thaiDate } from '../../lib/format'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { MEMBER_ROLE_LABEL } from '../../lib/labels'
import { getInstitutionDashboard } from '../../services/dashboard'
import { DirectoryShowcase } from '../public/DirectoryShowcase'
import { useAuth } from '../auth/useAuth'

/** /institution/:instId/dashboard (PROJECT_PLAN §8): issued/revoked counts, latest certificates and members. */
export function InstitutionDashboardPage() {
  const { instId = '' } = useParams()
  const { memberships } = useAuth()
  const role = memberships.find((m) => m.institution_id === instId)?.member_role
  const canIssue = role === 'owner' || role === 'admin' || role === 'issuer'
  const isAdmin = role === 'owner' || role === 'admin'
  const q = useQuery({ queryKey: ['inst-dashboard', instId], queryFn: () => getInstitutionDashboard(instId), enabled: Boolean(instId) })

  if (q.isPending) return <p>กำลังโหลด…</p>
  if (q.isError) return <FormError code="network_error" />
  const d = q.data

  return (
    <section className="flex flex-col gap-8">
      <PageHeader
        title="หน้าหลัก"
        lead={d.name}
        actions={canIssue && d.status === 'approved' ? (
          <Link to="../issue" relative="path" className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-medium text-on-dark transition-colors duration-150 hover:bg-ink-soft">ออกเกียรติบัตร</Link>
        ) : undefined}
      />

      {d.status !== 'approved' && (
        <div role="status" className="rounded-lg border-2 border-dashed border-amber bg-paper p-5">
          <p className="font-medium">{d.status === 'pending' ? 'สถาบันนี้รออนุมัติ' : 'สถาบันนี้ถูกระงับ'}</p>
          <p className="text-ink-soft">{d.status === 'pending' ? 'ยังออกเกียรติบัตรไม่ได้จนกว่าเจ้าหน้าที่ระบบจะอนุมัติ' : 'ออกเกียรติบัตรไม่ได้ในระหว่างนี้ ติดต่อเจ้าหน้าที่ระบบเพื่อสอบถามเหตุผล'}</p>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="brand" label="เกียรติบัตรที่มีผล" value={d.certs.verified} note={canIssue && !isAdmin ? 'เฉพาะที่คุณออก' : undefined} />
        <StatCard label="ถูกเพิกถอน" value={d.certs.revoked} />
        <StatCard label="กำลังบันทึกลงบล็อกเชน" value={d.certs.pending} />
        <StatCard tone="dark" label="บันทึกไม่สำเร็จ" value={d.certs.failed} note={d.certs.failed > 0 ? 'ลองบันทึกอีกครั้งได้ที่หน้าเกียรติบัตรที่ออกแล้ว' : undefined} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="recent-certs" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-certs" className="text-[1.625rem]">เกียรติบัตรล่าสุด</h2>
            {canIssue && <Link to="../issued" relative="path" className="font-medium underline">ดูทั้งหมด</Link>}
          </div>
          {d.recent.length === 0 ? <p className="text-ink-soft">ยังไม่มีเกียรติบัตร</p> : (
            <ul className="flex flex-col">
              {d.recent.map((c) => (
                <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-ink py-3 last:border-b">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{c.activity_name}</span>
                    <span className="text-sm text-ink-soft">{c.recipient_name ?? '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-3"><CertStatusBadge status={c.status} /><span className="text-ink-soft">{thaiDate(c.issued_at ?? c.created_at)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {isAdmin && (
          <section aria-labelledby="members-card" className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="members-card" className="text-[1.625rem]">สมาชิก</h2>
              <Link to="../members" relative="path" className="font-medium underline">จัดการสมาชิก</Link>
            </div>
            <p>{d.members.active.toLocaleString('th-TH')} คน{d.members.pending > 0 && <> · <strong>รออนุมัติ {d.members.pending} คน</strong></>}</p>
            <ul className="flex flex-col gap-2">
              {d.members.recent.map((m) => (
                <li key={m.user_id} className="flex justify-between gap-3">
                  <span>{m.name}</span>
                  <span className="text-sm text-ink-soft">{MEMBER_ROLE_LABEL[m.member_role]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <DirectoryShowcase excludeInstitution={instId} />
    </section>
  )
}
