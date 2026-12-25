import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { looksLikeEmail } from '../../lib/email'
import { useHeadingAfter } from '../../lib/focus'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { loadCode, useLoadFailure } from '../../lib/useLoadFailure'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { Face } from './parts'

/** /admin/admins (super_admin, PROJECT_PLAN §8): who the platform staff are; adding and removing need a fresh identity check. */
export function AdminsPage() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const [adding, setAdding] = useState(false)
  const [email, setEmail] = useState('')
  const [removing, setRemoving] = useState<AdminUser | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['admin-staff'], queryFn: listStaff })

  const missing = useLoadFailure(q)
  /** Also when the list could not be read again after a change: the rows stay, but may be old. */
  const failure = missing ?? (q.isRefetchError ? loadCode(q.error) : null)

  // The row that opened the question is gone with the person: the focus goes to the page heading.
  const toHeading = useHeadingAfter(removing !== null)
  const running = useRef(false) // at once, before the button is disabled

  const run = async (action: 'add' | 'remove', mail: string) => {
    if (running.current) return
    if (action === 'add' && !looksLikeEmail(mail)) return setError('invalid_email')
    setError(null)
    running.current = true
    setBusy(true)
    try {
      await send(action, mail)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const send = async (action: 'add' | 'remove', mail: string) => {
    if (!(await ensure())) return setError('reauth_required')
    const r = await managePlatformAdmin(action, mail)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['admin-staff'] })
    if (!r.ok) return setError(r.code) // the panel stays, with what was typed
    notifyResult(r, action === 'remove' ? 'ถอดเจ้าหน้าที่ระบบแล้ว' : r.data.invited ? 'เพิ่มเจ้าหน้าที่ระบบแล้ว และส่งอีเมลตั้งรหัสผ่านให้แล้ว' : 'เพิ่มเจ้าหน้าที่ระบบแล้ว')
    if (action === 'add') { setEmail(''); setAdding(false) } else { toHeading(); setRemoving(null) }
  }
  const add = (e: FormEvent) => { e.preventDefault(); void run('add', email.trim()) }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="เจ้าหน้าที่ระบบ" lead="เจ้าหน้าที่ระบบอนุมัติสถาบัน ดูแลผู้ใช้ และดูประวัติการทำรายการได้" actions={<Button onClick={() => { setError(null); setAdding(true) }}>เพิ่มเจ้าหน้าที่ระบบ</Button>} />
      {failure && <LoadError code={failure} onRetry={q.refetch} />}
      {!q.data ? !failure && <SkeletonRows /> : (
        <ul aria-label="เจ้าหน้าที่ระบบ" className="overflow-hidden rounded-lg bg-paper shadow-card">
          {q.data.map((u) => (
            <li key={u.id} className="flex items-center gap-3 border-t border-rule p-4 first:border-t-0 sm:gap-4 sm:px-5">
              <Face user={u} className="size-13" />
              <span className="min-w-0 flex-1">
                <span className="block wrap-anywhere font-medium">{u.name}</span>
                <span className="block wrap-anywhere text-ink-soft">{u.email}</span>
                <span className="block">{USER_ROLE_LABEL[u.role]}<span className="max-sm:hidden"> · </span><span className="max-sm:block">ตั้งแต่ {thaiDate(u.created_at)}</span></span>
              </span>
              {u.id === profile?.id ? <span className="font-medium">คุณ</span>
                : u.role === 'platform_admin' && <button type="button" onClick={() => { setError(null); setRemoving(u) }} aria-label={`ถอด ${u.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium underline">ถอด</button>}
            </li>
          ))}
        </ul>
      )}

      <Dialog side open={adding} locked={busy} title="เพิ่มเจ้าหน้าที่ระบบ" onClose={() => setAdding(false)}>
        <form noValidate onSubmit={add} className="flex flex-col gap-4">
          <TextField label="อีเมล" type="email" autoComplete="off" value={email} readOnly={busy} onChange={(e) => setEmail(e.target.value)} hint="ถ้ายังไม่มีบัญชี ระบบจะส่งอีเมลให้ตั้งรหัสผ่าน" />
          <FormError code={error} />
          <Button type="submit" loading={busy} className="self-start">เพิ่มเจ้าหน้าที่ระบบ</Button>
        </form>
      </Dialog>
      <Dialog open={removing !== null} locked={busy} title="ต้องการถอดเจ้าหน้าที่ระบบหรือไม่" onClose={() => setRemoving(null)}>
        <p><span className="block wrap-anywhere font-medium">{removing?.name}</span><span className="block wrap-anywhere">{removing?.email}</span></p>
        <p>บัญชียังใช้งานได้ตามปกติ บทบาทจะกลับเป็น "{USER_ROLE_LABEL.learner}" และเข้าหน้าเจ้าหน้าที่ระบบไม่ได้อีก</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy} onClick={() => { if (removing) void run('remove', removing.email) }}>ถอดเจ้าหน้าที่ระบบ</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>ยกเลิก</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
