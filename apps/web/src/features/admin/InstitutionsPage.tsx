import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterChips } from '../../components/ui/FilterChips'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading, useHeadingAfterPanel } from '../../lib/focus'
import { thaiDate } from '../../lib/format'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { useOpenId, useUrlState } from '../../lib/useUrlState'
import { listInstitutionsForAdmin, type AdminInstitution } from '../../services/admin'
import type { InstStatus } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { InstitutionPanel } from './InstitutionPanel'
import { InstitutionPill } from './InstitutionPill'
import { Face } from './parts'
import { siteOf } from './requests'

const FILTERS: (InstStatus | 'all')[] = ['all', 'approved', 'pending', 'suspended']
const TITLE = 'รายชื่อสถาบัน'
const websiteOf = (i: AdminInstitution) => siteOf(i.website)?.host ?? i.website ?? 'ไม่มีเว็บไซต์'

/** /admin/institutions — book figs 37–40: every institution in one table, and a panel for the open one. */
export function InstitutionsPage() {
  const [text, setText] = useUrlState<string>('q', '')
  const [status, setStatus] = useUrlState<InstStatus | 'all'>('status', 'all', FILTERS)
  const [, setParams] = useSearchParams()
  const panel = useOpenId()
  const { ensure, dialog } = useReauth()
  const q = useQuery({ queryKey: ['admin-institutions'], queryFn: () => listInstitutionsForAdmin() })
  const all = q.data ?? []
  const open = all.find((i) => i.id === panel.id)

  const words = text.trim().toLocaleLowerCase('th').split(/\s+/)
  const found = all.filter((i) => { const own = `${i.name} ${i.website ?? ''} ${i.contact_email ?? ''}`.toLocaleLowerCase('th'); return words.every((w) => own.includes(w)) })
  const inStatus = (s: InstStatus | 'all') => found.filter((i) => s === 'all' || i.status === s)
  const shown = inStatus(status)
  useHeadingAfterPanel(panel.id, q.data && shown)

  const columns: Column<AdminInstitution>[] = [
    { head: 'สถาบัน', lead: true, cell: (i) => (
      <span className="flex items-center gap-3">
        <Face inst={i} />
        <span className="min-w-0">
          <button type="button" onClick={() => panel.open(i.id)} className="block text-left font-medium hover:underline">{i.name}</button>
          <span className="block text-ink-soft max-md:hidden">{websiteOf(i)}</span>
        </span>
      </span>
    ) },
    { head: 'สถานะ', cell: (i) => <InstitutionPill inst={i} /> },
    { head: 'ลงทะเบียนเมื่อ', className: 'md:whitespace-nowrap', cell: (i) => thaiDate(i.created_at) },
  ]

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={TITLE} />
      <TextField label="ค้นหา" type="search" placeholder="ชื่อสถาบัน เว็บไซต์ หรืออีเมล" value={text} onChange={(e) => setText(e.target.value)} />
      <FilterChips label="กรองตามสถานะ" value={status} onChange={setStatus} chips={FILTERS.map((s) => ({ id: s, label: s === 'all' ? 'ทั้งหมด' : INST_STATUS_LABEL[s], count: q.data ? inStatus(s).length : null }))} />
      {q.isRefetchError && <LoadError onRetry={q.refetch} />}
      {q.isPending ? <SkeletonRows />
        : q.isLoadingError ? <LoadError onRetry={q.refetch} />
          : shown.length === 0 ? (
            <EmptyState title={all.length === 0 ? 'ยังไม่มีสถาบันในระบบ' : 'ไม่พบสถาบันที่ตรงกับเงื่อนไข'}
              action={all.length > 0 && <Button variant="secondary" onClick={(e) => { setParams({}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
          ) : <DataTable key={`${status} ${text}`} caption={TITLE} columns={columns} rows={shown} rowKey={(i) => i.id} pageSize={25} unit="แห่ง" compact stack="mark" opens minWidth="36rem" />}

      <Dialog side open={panel.id !== null && !q.isPending && !q.isLoadingError} title={open?.name ?? 'ข้อมูลสถาบัน'} onClose={panel.close}>
        {open ? <InstitutionPanel key={open.id} inst={open} ensure={ensure} /> : <p role="status">ไม่พบสถาบันนี้ ลิงก์อาจไม่ครบ</p>}
      </Dialog>
      {dialog}
    </section>
  )
}
