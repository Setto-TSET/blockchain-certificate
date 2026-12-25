import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable, Pager, type Column } from '../../components/ui/DataTable'
import { EmptyState } from '../../components/ui/EmptyState'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SelectField } from '../../components/ui/SelectField'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading, useHeadingAfter } from '../../lib/focus'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { lastSeen, MEMBER_STATUS_LABEL, type MemberStatus } from '../../lib/memberStatus'
import { useLoadFailure } from '../../lib/useLoadFailure'
import { useOpenId, useSettled, useUrlState } from '../../lib/useUrlState'
import { listUsers, USERS_PER_PAGE, type AdminUser } from '../../services/admin'
import { useReauth } from '../auth/useReauth'
import { MemberPill } from './MemberPill'
import { Face } from './parts'
import { UserPanel } from './UserPanel'

type Role = AdminUser['role']
const ROLES = Object.keys(USER_ROLE_LABEL) as Role[]
const STATUSES = Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]
const TITLE = 'รายชื่อสมาชิก'

/** /admin/users — book figs 41–44: every account, one page at a time from the database, and a panel for the open one. */
export function UsersPage() {
  const [text, setText] = useUrlState<string>('q', '', undefined, 'page')
  const [role, setRole] = useUrlState<Role | ''>('role', '', ['', ...ROLES], 'page')
  const [status, setStatus] = useUrlState<MemberStatus | ''>('status', '', ['', ...STATUSES], 'page')
  const [page, setPage] = useUrlState<string>('page', '1')
  const [, setParams] = useSearchParams()
  const panel = useOpenId()
  const { ensure, dialog } = useReauth()
  const search = useSettled(text.trim())
  const at = Math.max(1, Math.floor(Number(page)) || 1) - 1
  const q = useQuery({ queryKey: ['admin-users', 'page', search, role, status, at], queryFn: () => listUsers({ search, role, status, page: at }), placeholderData: keepPreviousData })
  const failure = useLoadFailure(q)
  const filtered = Boolean(text.trim() || role || status)
  /** What is shown is not yet the answer to what is asked. */
  const late = q.isPlaceholderData || search !== text.trim()

  // The panel of a deleted account leaves nothing to return to: its row goes too.
  const toHeading = useHeadingAfter(panel.id !== null)
  /** Deleted after its panel was closed: the focus may be on its row until the list is here without it. */
  const going = useRef<string | null>(null)
  useEffect(() => {
    if (!going.current || q.data?.rows.some((u) => u.id === going.current)) return
    going.current = null
    focusHeading()
  }, [q.data])
  const deleted = (id: string) => { if (panel.closeIf(id)) toHeading(); else going.current = id }

  const columns: Column<AdminUser>[] = [
    { head: 'ชื่อ', lead: true, cell: (u) => (
      <span className="flex items-center gap-3">
        <Face user={u} />
        <span className="min-w-0">
          <button type="button" onClick={() => panel.open(u.id)} className="block text-left font-medium hover:underline">{u.name}</button>
          <span className="block text-ink-soft max-md:hidden">{u.email}</span>
        </span>
      </span>
    ) },
    { head: 'บทบาท', cell: (u) => USER_ROLE_LABEL[u.role] },
    { head: 'สถานะ', cell: (u) => <MemberPill user={u} /> },
    { head: 'ใช้งานล่าสุด', className: 'md:whitespace-nowrap', cell: (u) => lastSeen(u.last_seen_at) },
  ]

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={TITLE} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="col-span-2 md:col-span-1"><TextField label="ค้นหา" type="search" placeholder="ชื่อ นามสกุล หรืออีเมล" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <SelectField label="บทบาท" value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
          <option value="">ทุกบทบาท</option>
          {ROLES.map((r) => <option key={r} value={r}>{USER_ROLE_LABEL[r]}</option>)}
        </SelectField>
        <SelectField label="สถานะ" value={status} onChange={(e) => setStatus(e.target.value as MemberStatus | '')}>
          <option value="">ทุกสถานะ</option>
          {STATUSES.map((s) => <option key={s} value={s}>{MEMBER_STATUS_LABEL[s]}</option>)}
        </SelectField>
      </div>

      {failure ? <LoadError code={failure} onRetry={q.refetch} />
        : !q.data || (late && q.data.total === 0) ? <SkeletonRows />
          : q.data.total === 0 ? (
            <EmptyState title={filtered ? 'ไม่พบสมาชิกที่ตรงกับเงื่อนไข' : 'ยังไม่มีสมาชิกในระบบ'}
              action={filtered && <Button variant="secondary" onClick={(e) => { setParams({}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
          ) : (
            // The page before stays, faded, until the next one is here.
            <div aria-busy={q.isPlaceholderData || undefined} className={`flex flex-col gap-4 transition-opacity duration-150 ${q.isPlaceholderData ? 'opacity-60' : ''}`}>
              <DataTable caption={TITLE} columns={columns} rows={q.data.rows} rowKey={(u) => u.id} compact stack="mark" opens />
              <Pager caption={TITLE} at={q.data.page} pages={Math.ceil(q.data.total / USERS_PER_PAGE)} total={q.data.total} unit="คน" onPage={(n) => setPage(String(n + 1))} />
            </div>
          )}
      <UserPanel id={panel.id} row={q.data?.rows.find((u) => u.id === panel.id)} ensure={ensure} onClose={panel.close} onDeleted={deleted} />
      {dialog}
    </section>
  )
}
