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
      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <p className="text-ink-soft">ไม่มีรายการในช่วงเวลานี้</p>}
      {q.data && q.data.length > 0 && <AuditTable rows={q.data} />}
    </section>
  )
}

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-paper shadow-card">
      <table className="w-full min-w-[40rem] text-left">
        <thead className="bg-surface">
          <tr><th className="p-4">เวลา</th><th className="p-4">ผู้ทำรายการ</th><th className="p-4">การทำรายการ</th><th className="p-4">รายการที่เกี่ยวข้อง</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-ink">
              <td className="whitespace-nowrap p-4 text-sm tabular">{when(r.created_at)}</td>
              <td className="p-4">{r.actor_name}</td>
              <td className="p-4">{auditActionLabel(r.action)}</td>
              <td className="p-4 text-ink-soft">{r.target_label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
