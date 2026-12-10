import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { SkeletonRows } from '../../components/ui/Skeleton'

/** /admin/admins (super_admin, PROJECT_PLAN §8): add or remove platform staff; both need a fresh identity check. */
export function AdminsPage() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['admin-staff'], queryFn: listStaff })

  const run = async (action: 'add' | 'remove', mail: string) => {
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(`${action}:${mail}`)
    const r = await managePlatformAdmin(action, mail)
    setBusy(null)
    notifyResult(r, action === 'add' ? (r.ok && r.data.invited ? 'เพิ่มเจ้าหน้าที่ระบบแล้ว และส่งอีเมลตั้งรหัสผ่านให้แล้ว' : 'เพิ่มเจ้าหน้าที่ระบบแล้ว') : 'ถอดเจ้าหน้าที่ระบบแล้ว')
    if (!r.ok) return setError(r.code)
    if (action === 'add') setEmail('')
    await qc.invalidateQueries({ queryKey: ['admin-staff'] })
  }

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="เจ้าหน้าที่ระบบ" lead="เจ้าหน้าที่ระบบอนุมัติสถาบัน ดูแลผู้ใช้ และดูประวัติการทำรายการได้" />

      <form
        className="flex max-w-2xl flex-col gap-4 rounded-lg bg-surface p-6 shadow-card md:p-8"
        onSubmit={(e) => { e.preventDefault(); void run('add', email.trim()) }}
      >
        <h2 className="text-[1.625rem]">เพิ่มเจ้าหน้าที่ระบบ</h2>
        <TextField label="อีเมล" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} hint="ถ้ายังไม่มีบัญชี ระบบจะส่งอีเมลให้ตั้งรหัสผ่าน" />
        <FormError code={error} />
        <Button type="submit" loading={busy === `add:${email.trim()}`} className="self-start">เพิ่มเจ้าหน้าที่ระบบ</Button>
      </form>

      {q.isPending && <SkeletonRows />}
      {q.isError && <FormError code="network_error" />}
      {q.data && (
        <ul className="flex flex-col">
          {q.data.map((u: AdminUser) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink py-4 last:border-b">
              <span className="flex flex-col">
                <span className="font-medium">{u.name}</span>
                <span className="text-sm text-ink-soft">{u.email} · {USER_ROLE_LABEL[u.role]} · ตั้งแต่ {thaiDate(u.created_at)}</span>
              </span>
              {u.role === 'platform_admin' && u.id !== profile?.id && (
                <Button variant="secondary" loading={busy === `remove:${u.email}`} onClick={() => void run('remove', u.email)}>ถอดเจ้าหน้าที่ระบบ</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </section>
  )
}
