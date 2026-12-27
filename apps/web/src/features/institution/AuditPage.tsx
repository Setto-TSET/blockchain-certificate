import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { RangeFilter, rangeSince, type Range } from '../../components/ui/RangeFilter'
import { downloadCsv } from '../../lib/csv'
import { auditActionLabel } from '../../lib/labels'
import { listInstitutionAudit, type AuditRow } from '../../services/audit'
import { recordExport } from '../../services/logs'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { DataTable } from '../../components/ui/DataTable'
import { EmptyState } from '../../components/ui/EmptyState'

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

/** /institution/:instId/audit (owner/admin): what happened in this institution, with CSV export (§12.14). */
export function AuditPage() {
  const { instId = '' } = useParams()
  const [range, setRange] = useState<Range>('30d')
  const q = useQuery({ queryKey: ['inst-audit', instId, range], queryFn: () => listInstitutionAudit(instId, rangeSince(range)) })

  const exportCsv = (rows: AuditRow[]) => {
    void recordExport('institution_audit', rows.length, range, instId)
    downloadCsv(`ประวัติการทำรายการ-${new Date().toISOString().slice(0, 10)}.csv`, rows, [
      { header: 'เวลา', value: (r) => r.created_at }, // GLOSSARY §6: ISO in reports so rows sort
      { header: 'ผู้ทำรายการ', value: (r) => r.actor_name },
      { header: 'การทำรายการ', value: (r) => auditActionLabel(r.action) },
      { header: 'รายการที่เกี่ยวข้อง', value: (r) => r.target_label },
    ])
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="ประวัติการทำรายการ"
        lead="ทุกการกระทำในสถาบันนี้ เช่น ออก เพิกถอน และเปลี่ยนสมาชิก"
        actions={q.data && q.data.length > 0 ? <Button variant="secondary" onClick={() => exportCsv(q.data)}>ส่งออก CSV</Button> : undefined}
      />
      <RangeFilter value={range} onChange={setRange} />
      {q.isPending && <SkeletonRows />}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && (
        <EmptyState title="ไม่มีรายการในช่วงเวลานี้" action={range !== 'all' ? <Button variant="secondary" onClick={() => setRange('all')}>ดูทั้งหมด</Button> : undefined}>
          รายการจะขึ้นที่นี่เมื่อมีการออกหรือเพิกถอนเกียรติบัตร หรือเปลี่ยนสมาชิกของสถาบัน
        </EmptyState>
      )}
      {q.data && q.data.length > 0 && <AuditTable rows={q.data} />}
    </section>
  )
}

/** `brief`: as the other tables of ประวัติการทำรายการและรายงาน, 50 rows at a time and two-line rows on a phone. */
export function AuditTable({ rows, brief = false }: { rows: AuditRow[]; brief?: boolean }) {
  return (
    <DataTable compact stack={brief ? 'brief' : true} {...(brief ? { pageSize: 50, unit: 'รายการ' } : {})} caption="ประวัติการทำรายการ" minWidth="40rem" rows={rows} rowKey={(r) => String(r.id)} columns={[
      { head: 'เวลา', className: 'whitespace-nowrap tabular', cell: (r) => when(r.created_at) },
      { head: 'ผู้ทำรายการ', cell: (r) => r.actor_name },
      { head: 'การทำรายการ', lead: true, cell: (r) => auditActionLabel(r.action) },
      { head: 'รายการที่เกี่ยวข้อง', className: 'text-ink-soft', cell: (r) => r.target_label },
    ]} />
  )
}
