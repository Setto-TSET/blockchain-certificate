import { useState } from 'react'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { DataTable } from '../../components/ui/DataTable'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { thaiDate } from '../../lib/format'
import type { IssuedCert } from '../../services/certificates'
import { CertPanel } from './CertPanel'

/** The certificates of one activity (already searched and filtered by the page). `view` changes with the search or status: the table then starts at page 1.
 *  The panel looks its certificate up in `all` (unfiltered), so a status change under a filter does not close it.
 *  Stays mounted when nothing matches, so the panel's result message is not lost when a retried certificate leaves the list. */
export function AlbumDetail({ instId, name, certs, all, view }: { instId: string; name: string; certs: IssuedCert[]; all: IssuedCert[]; view: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  return (
    <>
      {certs.length > 0 && <DataTable key={view} stack compact caption={`เกียรติบัตรของ ${name}`} minWidth="36rem" pageSize={20} rows={certs} rowKey={(c) => c.id} columns={[
        { head: 'ผู้รับ', sort: (c) => c.recipient_name, cell: (c) => (
          <>
            <button type="button" onClick={() => setOpenId(c.id)} className="-my-2 min-h-11 text-left font-medium underline decoration-field hover:decoration-2">{c.recipient_name || 'ไม่ระบุชื่อ'}</button>
            {c.student_email && <span className="block text-ink-soft">{c.student_email}</span>}
          </>
        ) },
        { head: 'วันที่ออก', className: 'whitespace-nowrap tabular', sort: (c) => c.created_at, cell: (c) => thaiDate(c.created_at) },
        { head: 'สถานะ', sort: (c) => CERT_STATUS_LABEL[c.status], cell: (c) => <CertStatusBadge status={c.status} /> },
      ]} />}
      <CertPanel instId={instId} cert={all.find((c) => c.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </>
  )
}
