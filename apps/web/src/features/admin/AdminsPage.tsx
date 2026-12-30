import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { useHeadingAfterPanel } from '../../lib/focus'
import { notifyResult, notifySuccess } from '../../lib/notify'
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
  // 'checking' is the identity check: the answer to the question is on its way, but nothing is sent yet.
  const [phase, setPhase] = useState<'checking' | 'sending' | null>(null)
  const busy = phase === 'sending'
  const [error, setError] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['admin-staff'], queryFn: listStaff })

  const canRemove = (u: AdminUser) => u.role === 'platform_admin' && u.id !== profile?.id
  // The row the question was opened from may go away, also after the question: the focus then goes to the page heading.
  useHeadingAfterPanel(removing?.id ?? null, q.data?.filter(canRemove))
  // A dialog that is locked does not stop Back: what fails after the page is left is told as a notice.
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  // `press` moves on when a question is closed: an identity check still running then sends nothing.
  const press = useRef(0)
  const closed = () => { press.current++; setPhase(null) }
  const closeAdd = () => { closed(); setAdding(false) }
  const closeRemove = () => { closed(); setRemoving(null) }
  const gone = removing !== null && q.data !== undefined && !q.data.some((u) => u.id === removing.id && u.role === 'platform_admin')
  // Somebody else removed them, or only the reply was lost. The change may be what the screen now shows: not said to have failed.
  useEffect(() => {
    if (!gone || phase) return
    if (error) notifyResult({ ok: false, code: error }, '', `“${removing.name}”`)
    setRemoving(null)
  }, [gone, phase]) // eslint-disable-line react-hooks/exhaustive-deps -- once, when the question stops fitting

  const run = async (action: 'add' | 'remove', mail: string) => {
    if (phase) return
    if (!mail) return setError('invalid_email')
    setError(null)
    setPhase('checking')
    const mine = press.current
    const ok = await ensure()
    if (mine !== press.current || !live.current) return // closed, or the page left, while the identity was checked: that was the answer
    if (!ok) { setPhase(null); return setError('reauth_required') }
    setPhase('sending')
    const r = await managePlatformAdmin(action, mail)
    // After any answer, also a failure: the reply may be all that was lost.
    const reread = () => {
      void qc.invalidateQueries({ queryKey: ['admin-requests'] }) // a member who is now staff waits no more
      return qc.invalidateQueries({ queryKey: ['admin-staff'] })
    }
    if (!r.ok) {
      void reread()
      if (!live.current) notifyResult(r, '', `${action === 'add' ? 'เพิ่มเจ้าหน้าที่ระบบ' : 'ถอดเจ้าหน้าที่ระบบ'} “${action === 'add' ? mail : removing?.name}” ไม่สำเร็จ`)
      setPhase(null)
      return setError(r.code) // the panel stays, with what was typed
    }
    // Out of the list first: the row must not come back if reading again fails.
    if (action === 'remove') qc.setQueryData<AdminUser[]>(['admin-staff'], (old) => old?.filter((u) => u.email !== mail))
    await reread()
    setPhase(null)
    if (action === 'add') {
      notifySuccess(r.data.invited ? 'เพิ่มเจ้าหน้าที่ระบบแล้ว และส่งอีเมลตั้งรหัสผ่านให้แล้ว' : 'เพิ่มเจ้าหน้าที่ระบบแล้ว', mail)
      setEmail('')
      setAdding(false)
    } else {
      notifySuccess('ถอดเจ้าหน้าที่ระบบแล้ว', removing?.name)
      setRemoving(null)
    }
  }
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!e.currentTarget.checkValidity()) return setError('invalid_email') // before the identity check: the field is type="email"
    void run('add', email.trim())
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="เจ้าหน้าที่ระบบ" lead="เจ้าหน้าที่ระบบอนุมัติสถาบัน ดูแลผู้ใช้ และดูประวัติการทำรายการได้" actions={<Button onClick={() => { setError(null); setAdding(true) }}>เพิ่มเจ้าหน้าที่ระบบ</Button>} />
      {q.isError && !q.isLoadingError && <LoadError onRetry={q.refetch} />}
      {q.isPending ? <SkeletonRows /> : q.isLoadingError ? <LoadError onRetry={q.refetch} /> : (
        <ul aria-label="เจ้าหน้าที่ระบบ" className="stagger overflow-hidden rounded-lg bg-paper shadow-card">
          {q.data?.map((u) => (
            <li key={u.id} className="flex items-center gap-3 border-t border-rule p-4 first:border-t-0 sm:gap-4 sm:px-5">
              <Face user={u} className="size-13" />
              <span className="min-w-0 flex-1">
                <span className="block wrap-anywhere font-medium">{u.name}</span>
                <span className="block wrap-anywhere text-ink-soft">{u.email}</span>
                <span className="block">{USER_ROLE_LABEL[u.role]}<span className="max-sm:hidden"> · </span><span className="max-sm:block">สมัครเมื่อ {thaiDate(u.created_at)}</span></span>
              </span>
              {u.id === profile?.id ? <span className="font-medium">คุณ</span>
                : canRemove(u) && <button type="button" onClick={() => { setError(null); setRemoving(u) }} aria-label={`ถอด ${u.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium underline">ถอด</button>}
            </li>
          ))}
        </ul>
      )}

      <Dialog side open={adding} locked={busy} title="เพิ่มเจ้าหน้าที่ระบบ" onClose={closeAdd}>
        <form noValidate onSubmit={add} className="flex flex-col gap-4">
          <TextField label="อีเมล" type="email" autoComplete="off" value={email} readOnly={phase !== null} onChange={(e) => setEmail(e.target.value)} hint="ถ้ายังไม่มีบัญชี ระบบจะส่งอีเมลให้ตั้งรหัสผ่าน" />
          <FormError code={error} />
          <Button type="submit" loading={phase !== null} className="self-start">เพิ่มเจ้าหน้าที่ระบบ</Button>
        </form>
      </Dialog>
      <Dialog open={removing !== null} locked={busy} title="ต้องการถอดเจ้าหน้าที่ระบบหรือไม่" onClose={closeRemove}>
        <p><span className="block wrap-anywhere font-medium">{removing?.name}</span><span className="block wrap-anywhere">{removing?.email}</span></p>
        <p>บัญชียังใช้งานได้ตามปกติ บทบาทจะกลับเป็น “{USER_ROLE_LABEL.learner}” และเข้าหน้าเจ้าหน้าที่ระบบไม่ได้อีก</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={phase !== null} onClick={() => { if (removing) void run('remove', removing.email) }}>ถอดเจ้าหน้าที่ระบบ</Button>
          <Button variant="secondary" disabled={busy} onClick={closeRemove}>ยกเลิก</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
