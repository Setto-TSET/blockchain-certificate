import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ClockIcon } from '../../components/ui/Icons'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonBlock } from '../../components/ui/Skeleton'
import { StatCard } from '../../components/ui/StatCard'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { getMonthBars, getRoleCounts, getStaffNumbers, type MonthBar } from '../../services/dashboard'
import { useAuth } from '../auth/useAuth'
import { countText, daysSince, KIND_LABEL, KINDS, sinceOf, useRequests } from './requests'
import { LOW_ISSUES, useSystemStatus } from './systemStatus'

const EVERY = 60_000
const n = (v: number) => v.toLocaleString('th-TH')

/** /admin/dashboard — book fig 36: what waits for staff first, then how much the system is used. Each part loads, and fails, by itself. */
export function AdminDashboardPage() {
  const numbers = useQuery({ queryKey: ['admin-dashboard', 'numbers'], queryFn: () => getStaffNumbers(), refetchInterval: EVERY })
  const months = useQuery({ queryKey: ['admin-dashboard', 'months'], queryFn: () => getMonthBars(), refetchInterval: EVERY })
  const roles = useQuery({ queryKey: ['admin-dashboard', 'roles'], queryFn: getRoleCounts, refetchInterval: EVERY })
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ภาพรวม" />
      <Waiting />
      <LowGas />
      <Part of={numbers} height="h-32">{(d) => (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          <StatCard label="สมาชิก" value={d.members} />
          <StatCard label="กำลังออนไลน์" value={d.online} />
          <StatCard label="สถาบันที่ผ่านการยืนยัน" value={d.institutions} />
          <StatCard label="เกียรติบัตรที่ออกแล้ว" value={d.issued} />
        </div>
      )}</Part>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card id="monthly" title="เกียรติบัตรรายเดือน"><Part of={months} height="h-64">{(bars) => <MonthChart bars={bars} />}</Part></Card>
        <Card id="by-role" title="ผู้ใช้แยกตามบทบาท"><Part of={roles} height="h-64">{(rows) => <RoleBars rows={rows} />}</Part></Card>
      </div>
    </section>
  )
}

const Card = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg bg-paper p-5 shadow-card md:p-6"><h2 id={id} className="text-xl">{title}</h2>{children}</section>
)

/** A block of the right height until the first answer. A refresh that failed keeps what was shown.
 *  A part that failed stays so while it is read again (TanStack then says pending), so its button does not go away under a person. */
function Part<T>({ of: q, height, children }: { of: { data: T | undefined; errorUpdateCount: number; refetch: () => Promise<unknown> }; height: string; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return children(q.data)
  return q.errorUpdateCount > 0 ? <LoadError onRetry={q.refetch} /> : <SkeletonBlock className={height} />
}

/** How much waits, and for how long. The same lists as the request page, so an answer there counts here at once. */
function Waiting() {
  const q = useRequests()
  if (q.loading) return <SkeletonBlock className="h-48" />
  const total = countText(q.count('all'))
  if (total === '0') return <p role="status" className="rounded-lg bg-paper p-5 font-medium shadow-card">ไม่มีคำขอที่รอการยืนยัน</p>
  return (
    <section aria-labelledby="waiting" className="flex flex-col gap-3">
      <div className="flex flex-col gap-4 rounded-lg bg-brand p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="waiting" className="text-2xl">{total ? `รอตรวจ ${total} รายการ` : 'รอตรวจ'}</h2>
          {q.reqs.length > 0 && <Link to="/admin/requests" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">เริ่มตรวจ</Link>}
        </div>
        <ul className="-mx-2 grid divide-y divide-ink/25 border-t border-ink/25 sm:-mx-5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {KINDS.map((k) => {
            const count = countText(q.count(k))
            const first = q.reqs.find((r) => r.kind === k) // the longest wait comes first
            const days = first && daysSince(sinceOf(first))
            // A number can be unknown with nothing failed (a full list that was just emptied): then no line.
            const line = !count ? (q.missing.includes(k) ? 'โหลดไม่ได้' : null) : days === undefined ? 'ไม่มีรายการรอ' : days === 0 ? 'เข้ามาวันนี้' : `รอนานที่สุด ${n(days)} วัน`
            return (
              <li key={k}>
                <Link to={`/admin/requests?tab=${k}`} className="flex h-full flex-col gap-1 px-2 py-4 underline-offset-4 hover:underline sm:px-5">
                  <span className="flex items-baseline justify-between gap-3"><span className="font-medium">{KIND_LABEL[k]}</span>{count && <span className="font-serif text-4xl leading-tight italic tabular">{count}</span>}</span>
                  {line && <span>{line}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
      {q.missing.length > 0 && <LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={q.retry} />}
    </section>
  )
}

/** Only the super admin can read the wallet; warn here before issuing starts to fail. */
function LowGas() {
  const { profile } = useAuth()
  const left = useSystemStatus(profile?.role === 'super_admin').data?.issues_left
  if (left == null || left >= LOW_ISSUES) return null
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-field bg-paper p-4">
      <ClockIcon className="shrink-0 text-amber" />
      <span className="min-w-0 flex-1 basis-56 font-medium">ค่าแก๊สเหลือพอออกเกียรติบัตรอีกประมาณ {n(left)} ใบ</span>
      <Link to="/admin/system#gas" className="inline-flex min-h-11 items-center font-medium underline">เติมค่าแก๊ส</Link>
    </p>
  )
}

const MONTH = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('th-TH', { month: 'short' })

/** Monthly issued / revoked bars, drawn with plain elements (no chart library) and a table for screen readers. */
function MonthChart({ bars }: { bars: MonthBar[] }) {
  const max = Math.max(1, ...bars.map((b) => Math.max(b.issued, b.revoked)))
  if (bars.every((b) => b.issued === 0 && b.revoked === 0)) {
    return <p className="rounded-md bg-surface p-6 text-ink-soft">ยังไม่มีการออกหรือเพิกถอนเกียรติบัตรใน 12 เดือนนี้</p>
  }
  return (
    <figure className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex h-48 items-end gap-1 border-b border-field sm:gap-2">
        {bars.map((b) => (
          <div key={b.month} className="flex h-full flex-1 items-end justify-center gap-0.5 sm:gap-1">
            {b.issued > 0 && <span className="bar-up w-1/2 max-w-5 rounded-t-sm border border-field bg-brand" style={{ height: `${(b.issued / max) * 100}%` }} title={n(b.issued)} />}
            {b.revoked > 0 && <span className="bar-up w-1/2 max-w-5 rounded-t-sm bg-ink" style={{ height: `${(b.revoked / max) * 100}%` }} title={n(b.revoked)} />}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-1 text-center text-ink-soft sm:gap-2 max-sm:[&>span:not(:nth-child(3n))]:invisible">
        {bars.map((b) => <span key={b.month} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{MONTH(b.month)}</span>)}
      </div>
      <figcaption className="flex flex-wrap gap-5">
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

/** Every role, also one with nobody in it. The bar compares; the number beside it is the fact. */
function RoleBars({ rows }: { rows: Awaited<ReturnType<typeof getRoleCounts>> }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <dl className="flex flex-col gap-4">
      {rows.map((r) => (
        <div key={r.role} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-4"><dt>{USER_ROLE_LABEL[r.role]}</dt><dd className="font-medium tabular">{n(r.count)}</dd></div>
          {r.count > 0 && <span aria-hidden="true" className="bar-across h-2.5 min-w-1 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />}
        </div>
      ))}
    </dl>
  )
}
