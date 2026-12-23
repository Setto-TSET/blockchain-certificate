import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { Donut } from '../../components/Donut'
import { INST_STATUS_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
import { getAdminDashboard, type MonthBar } from '../../services/dashboard'
import { getSystemStatus } from '../../services/logs'
import { useAuth } from '../auth/useAuth'
import { SkeletonDashboard } from '../../components/ui/Skeleton'

const MONTH = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('th-TH', { month: 'short' })

/** Monthly issued / revoked bars, drawn with plain elements (no chart library) and a table fallback for screen readers. */
function MonthChart({ bars }: { bars: MonthBar[] }) {
  const max = Math.max(1, ...bars.map((b) => Math.max(b.issued, b.revoked)))
  if (bars.every((b) => b.issued === 0 && b.revoked === 0)) {
    return <p className="rounded-md bg-surface p-6 text-ink-soft">ยังไม่มีการออกหรือเพิกถอนเกียรติบัตรใน 12 เดือนนี้</p>
  }
  return (
    <figure className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex h-48 items-end gap-2 border-b border-rule">
        {bars.map((b) => (
          <div key={b.month} className="flex h-full flex-1 items-end justify-center gap-1">
            {b.issued > 0 && <span className="w-1/2 max-w-5 rounded-t-sm border border-field bg-brand" style={{ height: `${(b.issued / max) * 100}%` }} title={`${b.issued}`} />}
            {b.revoked > 0 && <span className="w-1/2 max-w-5 rounded-t-sm bg-ink" style={{ height: `${(b.revoked / max) * 100}%` }} title={`${b.revoked}`} />}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-2 text-center text-sm text-ink-soft max-sm:[&>span:not(:nth-child(3n))]:invisible">
        {bars.map((b) => <span key={b.month} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{MONTH(b.month)}</span>)}
      </div>
      <figcaption className="flex flex-wrap gap-5 text-sm">
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm border border-field bg-brand" />ออกเกียรติบัตร</span>
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-ink" />เพิกถอน</span>
      </figcaption>
      <table className="sr-only">
        <caption>เกียรติบัตรรายเดือน 12 เดือนล่าสุด</caption>
        <thead><tr><th>เดือน</th><th>ออกเกียรติบัตร</th><th>เพิกถอน</th></tr></thead>
        <tbody>{bars.map((b) => <tr key={b.month}><td>{MONTH(b.month)}</td><td>{b.issued}</td><td>{b.revoked}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** /admin/dashboard — book fig 36: members by type and online/offline as donuts; then the monthly certificate chart and roles. */
export function AdminDashboardPage() {
  const q = useQuery({ queryKey: ['admin-dashboard'], queryFn: () => getAdminDashboard(), refetchInterval: 60_000 })
  const { profile } = useAuth()
  // Only the super admin can read the wallet (system-status); warn here before issuing starts failing.
  const sys = useQuery({ queryKey: ['system-status'], queryFn: async () => { const r = await getSystemStatus(); if (!r.ok) throw new Error(r.code); return r.data }, enabled: profile?.role === 'super_admin', staleTime: 60_000 })
  const lowGas = sys.data?.issues_left != null && sys.data.issues_left < 20
  if (q.isPending) return <SkeletonDashboard charts />
  if (q.isError) return <FormError code="network_error" />
  const d = q.data
  const totalUsers = Object.values(d.users).reduce((a, b) => a + b, 0)
  const instTotal = Object.values(d.institutions).reduce((a, b) => a + b, 0)

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="ภาพรวม" lead="ภาพรวมการใช้งานทั้งระบบ อัปเดตทุก 1 นาที" />

      {/* Book fig 36: everyone registered by type, and who is using the system right now */}
      <div className="grid grid-cols-1 gap-6 rounded-lg bg-paper p-6 shadow-card md:p-8 lg:grid-cols-2">
        <Donut title="สมาชิกทั้งหมด" slices={[
          { label: 'ผู้ดูแลระบบ', value: d.users.platform_admin + d.users.super_admin, tone: 'ink' },
          { label: 'สถาบัน', value: instTotal, tone: 'grey' },
          { label: 'สมาชิก', value: d.users.learner + d.users.educator, tone: 'brand' },
        ]} />
        <Donut title="กำลังใช้งาน" slices={[
          { label: 'ออนไลน์', value: d.online, tone: 'seal' },
          { label: 'ออฟไลน์', value: Math.max(0, totalUsers - d.online), tone: 'grey' },
        ]} />
      </div>
      {lowGas && (
        <p role="alert" className="rounded-lg border-2 border-field bg-brand p-4 font-medium">
          ค่าแก๊สในกระเป๋าระบบเหลือพอออกเกียรติบัตรอีกประมาณ {sys.data?.issues_left} ใบ <Link to="../system#gas" relative="path" className="underline">เติมค่าแก๊ส</Link>
        </p>
      )}
      {d.institutions.pending > 0 && (
        <p role="status" className="rounded-lg border-2 border-dashed border-field bg-paper p-4">
          มีคำขอยืนยันสถานะสถาบันรอ {d.institutions.pending} แห่ง <Link to="../requests" relative="path" className="font-medium underline">ไปที่คำขอยืนยันสถานะ</Link>
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="monthly" className="flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card md:p-8">
          <h2 id="monthly" className="text-[1.625rem]">เกียรติบัตรรายเดือน</h2>
          <MonthChart bars={d.months} />
        </section>
        <section aria-labelledby="by-role" className="flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card md:p-8">
          <h2 id="by-role" className="text-[1.625rem]">ผู้ใช้แยกตามบทบาท</h2>
          <dl className="flex flex-col">
            {(Object.keys(d.users) as (keyof typeof d.users)[]).map((r) => (
              <div key={r} className="flex justify-between gap-4 border-t border-rule py-2.5 last:border-b">
                <dt>{USER_ROLE_LABEL[r]}</dt><dd className="font-medium tabular">{d.users[r].toLocaleString('th-TH')}</dd>
              </div>
            ))}
          </dl>
          <p className="text-ink-soft">สถาบัน: {(Object.keys(d.institutions) as (keyof typeof d.institutions)[]).map((s) => `${INST_STATUS_LABEL[s]} ${d.institutions[s]}`).join(' · ')}</p>
        </section>
      </div>

    </section>
  )
}
