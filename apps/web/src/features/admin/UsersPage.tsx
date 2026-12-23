import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useOpenItem, useUrlState } from '../../lib/useUrlState'
import { useState } from 'react'
import { DocMarkBadge } from '../../components/CertThumb'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { PillTabs } from '../../components/ui/PillTabs'
import { ProfileHero } from '../../components/ProfileHero'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { listUsers, manageUser, setUserSuspended, shortId, type AdminUser } from '../../services/admin'
import { ONLINE_WINDOW_MS } from '../../services/dashboard'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'

type Role = AdminUser['role']
type Act = 'delete' | 'suspend' | 'verify'
const ROLES = Object.keys(USER_ROLE_LABEL) as Role[]
const selectClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
const ASK: Record<Act, string> = { delete: 'ต้องการลบบัญชีหรือไม่', suspend: 'ต้องการระงับบัญชีหรือไม่', verify: 'ต้องการยืนยันสถานะสมาชิกหรือไม่' }
const DONE: Record<Act, string> = { delete: 'ทำการลบบัญชีเรียบร้อย', suspend: 'ทำการเปลี่ยนสถานะเรียบร้อย', verify: 'ทำการยืนยันสถานะเรียบร้อย' }
const online = (u: AdminUser) => u.last_seen_at !== null && Date.now() - new Date(u.last_seen_at).getTime() < ONLINE_WINDOW_MS

/** /admin/users — book figs 41–44: members as cards (ID), detail, ลบบัญชี with confirmation; plus suspend and verify (D-042). */
export function UsersPage() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const [applied, setApplied] = useUrlState<string>('q', '')
  const [search, setSearch] = useState<string>(applied)
  const [role, setRole] = useUrlState<Role | ''>('role', '', ['', ...ROLES])
  const [act, setAct] = useState<{ kind: Act; user: AdminUser } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const q = useQuery({ queryKey: ['admin-users', applied, role], queryFn: () => listUsers({ search: applied, role: role || undefined }) })
  const [open, setOpen] = useOpenItem(q.data)

  // Same rule as the API: never yourself or a super_admin; other staff only by a super_admin.
  const canTouch = (u: AdminUser) => u.id !== profile?.id && u.role !== 'super_admin' && (u.role !== 'platform_admin' || profile?.role === 'super_admin')
  const verifiable = (u: AdminUser) => (u.role === 'learner' || u.role === 'educator') && !u.verified_at

  const confirm = async () => {
    if (!act) return
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const { kind, user } = act
    const r = kind === 'suspend'
      ? await setUserSuspended(user.id, user.is_active, reason.trim() || undefined)
      : await manageUser(kind === 'delete' ? { action: 'delete', user_id: user.id } : { action: 'verify', user_id: user.id, approve: true })
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setAct(null)
    setOpen(null)
    setReason('')
    setResult({ ok: true, title: kind === 'suspend' && !user.is_active ? 'คืนสถานะบัญชีเรียบร้อย' : DONE[kind], detail: user.name })
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
  }

  return (
    <section className="flex flex-col gap-6">
      {open ? (
        <UserDetail user={open} canTouch={canTouch(open)} verifiable={verifiable(open)}
          onAct={(kind) => { setError(null); setAct({ kind, user: open }) }} />
      ) : <>
      <PageHeader title="รายชื่อสมาชิก" />
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(search.trim()) }}>
        <div className="min-w-[16rem] flex-1"><TextField label="ค้นหา" type="search" placeholder="ชื่อ นามสกุล หรืออีเมล" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="flex flex-col gap-1">
          <label htmlFor="role-filter" className="font-medium">บทบาท</label>
          <select id="role-filter" className={selectClass} value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
            <option value="">ทุกบทบาท</option>
            {ROLES.map((r) => <option key={r} value={r}>{USER_ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <Button type="submit">ค้นหา</Button>
      </form>

      {q.isPending && <SkeletonRows />}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <EmptyState title={applied.trim() || role ? 'ไม่พบสมาชิกที่ตรงกับเงื่อนไข ลองเปลี่ยนคำค้นหรือบทบาท' : 'ยังไม่มีสมาชิกในระบบ'} />}
      {q.data && q.data.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-4">
          {q.data.map((u, n) => (
            <li key={u.id}>
              <button type="button" onClick={() => { setOpen(u); setError(null) }} aria-label={`ดูข้อมูล ${u.name}`}
                className="flex w-full flex-col overflow-hidden rounded-lg bg-paper text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                <span className="relative block aspect-square border-b border-rule">
                  <ProfileCover name={u.name} image={u.avatar_url} tone={(['brand', 'dark', 'grey'] as const)[n % 3]} />
                  {u.verified_at && <span className="absolute right-2 top-2"><DocMarkBadge mark="ok" /></span>}
                </span>
                <span className="flex flex-col gap-0.5 p-3">
                  <span className="truncate font-medium leading-snug">{u.name}</span>
                  <span className="text-ink-soft tabular">ID : {shortId(u.id)}</span>
                  <span className="inline-flex items-center gap-2 text-ink-soft">
                    {u.is_active ? <><span aria-hidden="true" className={`size-2.5 rounded-full border border-field ${online(u) ? 'bg-brand' : 'bg-paper'}`} />{online(u) ? 'ออนไลน์' : USER_ROLE_LABEL[u.role]}</> : <strong className="text-ink">ถูกระงับ</strong>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      </>}

      <Dialog open={act !== null} title={act ? (act.kind === 'suspend' && !act.user.is_active ? 'ต้องการคืนสถานะบัญชีหรือไม่' : ASK[act.kind]) : ''} onClose={() => setAct(null)}>
        {act && (
          <>
            <p className="font-medium">{act.user.name}</p>
            <p className="text-ink-soft">
              {act.kind === 'delete' && 'บัญชีจะเข้าสู่ระบบไม่ได้อีกและหายจากรายชื่อ เกียรติบัตรที่สถาบันออกไปแล้วยังตรวจสอบได้ตามเดิม'}
              {act.kind === 'suspend' && (act.user.is_active ? 'บัญชีจะเข้าสู่ระบบไม่ได้จนกว่าจะคืนสถานะ ข้อมูลยังอยู่ครบ' : 'บัญชีจะกลับมาเข้าสู่ระบบได้ตามปกติ')}
              {act.kind === 'verify' && 'สมาชิกจะมีเครื่องหมายผ่านการยืนยันบนการ์ดและโปรไฟล์'}
            </p>
            {act.kind === 'suspend' && act.user.is_active && <TextField label="เหตุผล (ไม่บังคับ)" value={reason} onChange={(e) => setReason(e.target.value)} />}
            <FormError code={error} />
            <div className="flex flex-wrap gap-3">
              <Button loading={busy} onClick={() => void confirm()}>ยืนยัน</Button>
              <Button variant="secondary" onClick={() => setAct(null)}>ยกเลิก</Button>
            </div>
          </>
        )}
      </Dialog>
      <ResultDialog result={result} onClose={() => setResult(null)} closeLabel="เรียบร้อย" />
      {dialog}
    </section>
  )
}

type DetailTab = 'personal' | 'account'

/** Member detail for staff (D-075): the same header card + side tabs as ข้อมูลส่วนตัว, read-only, with the account actions
 * in the header. Replaces the book's detail pop-up (figs 42–44), same facts and actions. */
function UserDetail({ user, canTouch, verifiable, onAct }: {
  user: AdminUser; canTouch: boolean; verifiable: boolean; onAct: (kind: Act) => void
}) {
  const [tab, setTab] = useState<DetailTab>('personal')
  const account = user.is_active ? (online(user) ? 'ออนไลน์' : 'ใช้งานได้') : 'ถูกระงับ'
  const panel = (key: DetailTab) => ({
    role: 'tabpanel', id: `user-detail-panel-${key}`, 'aria-labelledby': `user-detail-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    className: 'flex flex-col gap-4',
  }) as const
  return (
    <>
      <ProfileHero name={user.name} avatarUrl={user.avatar_url}
        status={<VerifiedStatus verified={Boolean(user.verified_at)} by={user.verified_by_label} at={user.verified_at} />}
        facts={[`ID : ${shortId(user.id)}`, USER_ROLE_LABEL[user.role], ...(user.university ? [user.university] : [])]} skills={[]}
        actions={<>
          {verifiable && <Button onClick={() => onAct('verify')}>ยืนยันสถานะ</Button>}
          {canTouch && <Button variant="secondary" onClick={() => onAct('suspend')}>{user.is_active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>}
          {canTouch && <Button className="bg-void text-on-void hover:bg-void" onClick={() => onAct('delete')}>ลบบัญชี</Button>}
        </>}
        stats={[]} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของข้อมูลสมาชิก" idPrefix="user-detail" value={tab} onChange={setTab}
          tabs={[{ key: 'personal', label: 'ข้อมูลส่วนตัว' }, { key: 'account', label: 'สถานะบัญชี' }]} />
        <div className="flex flex-col gap-6 rounded-lg bg-paper p-4 shadow-card sm:p-6">
          <div {...panel('personal')}>
            <h2 className="font-display text-xl">ข้อมูลส่วนตัว</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              <dt className="font-medium">ชื่อ-นามสกุล</dt><dd>{user.name}</dd>
              <dt className="font-medium">อีเมล</dt><dd className="break-all">{user.email}</dd>
              <dt className="font-medium">บทบาท</dt><dd>{USER_ROLE_LABEL[user.role]}</dd>
              <dt className="font-medium">สถานศึกษา</dt><dd>{user.university || '—'}</dd>
              <dt className="font-medium">สมัครเมื่อ</dt><dd>{thaiDate(user.created_at)}</dd>
            </dl>
          </div>
          <div {...panel('account')}>
            <h2 className="font-display text-xl">สถานะบัญชี</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              <dt className="font-medium">สถานะการยืนยัน</dt>
              <dd><VerifiedStatus verified={Boolean(user.verified_at)} by={user.verified_by_label} at={user.verified_at} /></dd>
              <dt className="font-medium">บัญชี</dt><dd>{account}</dd>
            </dl>
          </div>
        </div>
      </div>
    </>
  )
}
