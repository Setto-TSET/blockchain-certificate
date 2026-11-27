import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listUsers, setUserSuspended, type AdminUser } from '../../services/admin'
import { ONLINE_WINDOW_MS } from '../../services/dashboard'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'

type Role = AdminUser['role']
const ROLES = Object.keys(USER_ROLE_LABEL) as Role[]
const selectClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'

/** /admin/users (PROJECT_PLAN §8): every account, search and filter; suspend or restore with a fresh identity check. */
export function UsersPage() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const [search, setSearch] = useState('')
  const [applied, setApplied] = useState('')
  const [role, setRole] = useState<Role | ''>('')
  const [target, setTarget] = useState<AdminUser | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['admin-users', applied, role], queryFn: () => listUsers({ search: applied, role: role || undefined }) })

  const canTouch = (u: AdminUser) =>
    u.id !== profile?.id && u.role !== 'super_admin' && (u.role !== 'platform_admin' || profile?.role === 'super_admin')

  const confirm = async () => {
    if (!target) return
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await setUserSuspended(target.id, target.is_active, reason.trim() || undefined)
    setBusy(false)
    notifyResult(r, target.is_active ? 'ระงับบัญชีแล้ว' : 'คืนสถานะบัญชีแล้ว')
    if (r.ok) {
      setTarget(null)
      setReason('')
      await qc.invalidateQueries({ queryKey: ['admin-users'] })
    } else setError(r.code)
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="รายชื่อสมาชิก" lead="บัญชีทุกบทบาทในระบบ ค้นหาจากชื่อหรืออีเมล" />
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(search) }}>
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

      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <p className="text-ink-soft">{applied.trim() || role ? 'ไม่พบผู้ใช้ที่ตรงกับเงื่อนไข ลองเปลี่ยนคำค้นหรือบทบาท' : 'ยังไม่มีผู้ใช้ในระบบ'}</p>}
      {q.data && q.data.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-paper shadow-card">
          <table className="w-full min-w-[48rem] text-left">
            <thead className="bg-surface">
              <tr><th className="p-4">ชื่อ</th><th className="p-4">บทบาท</th><th className="p-4">สมัครเมื่อ</th><th className="p-4">สถานะ</th><th className="p-4"><span className="sr-only">การทำรายการ</span></th></tr>
            </thead>
            <tbody>
              {q.data.map((u) => {
                const online = u.last_seen_at !== null && Date.now() - new Date(u.last_seen_at).getTime() < ONLINE_WINDOW_MS
                return (
                  <tr key={u.id} className="border-t border-ink">
                    <td className="p-4"><span className="font-medium">{u.name}</span><br /><span className="text-sm text-ink-soft">{u.email}</span></td>
                    <td className="p-4">{USER_ROLE_LABEL[u.role]}</td>
                    <td className="whitespace-nowrap p-4">{thaiDate(u.created_at)}</td>
                    <td className="whitespace-nowrap p-4">
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden="true" className={`size-2.5 rounded-full border border-ink ${online ? 'bg-brand' : 'bg-paper'}`} />
                          {online ? 'ออนไลน์' : 'ใช้งานได้'}
                        </span>
                      ) : <strong>ถูกระงับ</strong>}
                    </td>
                    <td className="p-4">
                      {canTouch(u) && <Button variant="secondary" onClick={() => { setTarget(u); setError(null) }}>{u.is_active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={target !== null} title={target?.is_active ? 'ระงับบัญชีผู้ใช้' : 'คืนสถานะบัญชีผู้ใช้'} onClose={() => setTarget(null)}>
        <p>{target?.is_active
          ? `${target.name} จะเข้าสู่ระบบไม่ได้จนกว่าจะคืนสถานะ เกียรติบัตรและแฟ้มสะสมผลงานยังอยู่ครบ`
          : `${target?.name ?? ''} จะกลับมาเข้าสู่ระบบได้ตามปกติ`}</p>
        {target?.is_active && <TextField label="เหตุผล (ไม่บังคับ)" value={reason} onChange={(e) => setReason(e.target.value)} />}
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy} onClick={() => void confirm()}>{target?.is_active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>
          <Button variant="secondary" onClick={() => setTarget(null)}>ปิด</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
