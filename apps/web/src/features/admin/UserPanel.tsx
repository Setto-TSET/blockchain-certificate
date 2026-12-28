import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LoadError } from '../../components/ui/LoadError'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { lastSeen } from '../../lib/memberStatus'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { getUser, manageUser, setUserSuspended, shortId, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { MemberPill } from './MemberPill'
import { Face, Facts } from './parts'
import { Question, useAsk } from './Question'
import { TEXT } from './RequestDetail'
import { answer } from './requests'

type Act = 'verify' | 'suspend' | 'restore' | 'delete'

/** One account, also one that is not on the page of the list that is shown (`row`: the one that is). */
export function UserPanel({ id, row, ensure, onClose, onDeleted }: {
  id: string | null; row?: AdminUser; ensure: () => Promise<boolean>; onClose: () => void; onDeleted: () => void
}) {
  const q = useQuery({ queryKey: ['admin-users', 'one', id], queryFn: () => getUser(id!), enabled: id !== null })
  const user = q.data === undefined ? row : q.data // not read yet, or the read failed: the row of the list. null: there is no such account
  return (
    <Dialog side open={id !== null} title={user?.name ?? 'ข้อมูลสมาชิก'} onClose={onClose}>
      {user ? <>{q.isError && <LoadError onRetry={q.refetch} />}<Account key={user.id} user={user} ensure={ensure} onDeleted={onDeleted} /></>
        : q.isPending ? <SkeletonPage />
          : q.isError ? <LoadError onRetry={q.refetch} />
            : <p role="status">ไม่พบบัญชีนี้ บัญชีอาจถูกลบไปแล้ว หรือลิงก์ไม่ครบ</p>}
    </Dialog>
  )
}

function Account({ user, ensure, onDeleted }: { user: AdminUser; ensure: () => Promise<boolean>; onDeleted: () => void }) {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ask, close, opener } = useAsk<Act>()
  const [reason, setReason] = useState('')
  // Same rule as the API: never yourself or a super_admin; other staff only by a super_admin.
  const canTouch = user.id !== profile?.id && user.role !== 'super_admin' && (user.role !== 'platform_admin' || profile?.role === 'super_admin')
  const canVerify = (user.role === 'learner' || user.role === 'educator') && !user.verified_at
  const active = user.is_active
  const can: Record<Act, boolean> = { verify: canVerify, suspend: canTouch && active, restore: canTouch && !active, delete: canTouch }
  const toggle: Act = active ? 'suspend' : 'restore'
  // The question about confirming holds for what it was asked about: never rejected, or rejected at that time.
  // Not memberStatus: that says "suspended" whatever was answered.
  const rejected = user.verification_rejected_at ?? null
  const [askedAt, setAskedAt] = useState(rejected)
  const verify = opener('verify')
  const about = { subject: user.name, moot: ask !== null && (!can[ask] || (ask === 'verify' && rejected !== askedAt)), onNo: close }
  /** After any answer of the API, also a failure: the reply may be all that was lost. */
  const reread = (users: QueryKey = ['admin-users']) => {
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    return qc.invalidateQueries({ queryKey: users })
  }

  const send = async (act: Act, still: () => boolean) => {
    if (!(await ensure())) return 'reauth_required'
    if (!still()) return null // the panel was closed while the identity was checked: that was the answer
    const r = act === 'suspend' || act === 'restore' ? await setUserSuspended(user.id, act === 'suspend', act === 'suspend' ? reason.trim() || undefined : undefined)
      // A request is answered as on its own page, so an answer somebody gave in the meantime is not written over.
      : act === 'verify' && !rejected ? await answer({ kind: 'member', user }, true, '')
        : await manageUser(act === 'delete' ? { action: 'delete', user_id: user.id } : { action: 'verify', user_id: user.id, approve: true })
    if (!r.ok) {
      if (r.code !== 'already_reviewed') { void reread(); return r.code }
      notifyResult(r, '', `"${user.name}"`)
      await reread()
      close()
      return null
    }
    notifySuccess({ verify: 'ยืนยันสถานะสมาชิกแล้ว', suspend: 'ระงับบัญชีแล้ว', restore: 'คืนสถานะบัญชีแล้ว', delete: 'ลบบัญชีแล้ว' }[act], user.name)
    // Closing here: the list only, so the panel does not turn into "not found" on its way out.
    if (act === 'delete' && still()) { onDeleted(); void reread(['admin-users', 'page']); return null }
    // What is now so goes in first: it stays on the screen if reading again fails.
    // Onto what is in the cache now: the account may have been read again since the press.
    const now = act === 'verify' ? { verified_at: new Date().toISOString() } : { is_active: act === 'restore' }
    if (act !== 'delete') qc.setQueryData<AdminUser | null>(['admin-users', 'one', user.id], (old) => (old === null ? null : { ...(old ?? user), ...now }))
    // Awaited, so the question does not give way to buttons of the old state.
    await reread()
    setReason('')
    close()
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <Face user={user} className="size-16" />
        <div className="flex min-w-0 flex-col items-start gap-1.5"><span>{USER_ROLE_LABEL[user.role]}</span><MemberPill user={user} /></div>
      </div>
      <Facts rows={[
        ...(user.verified_at ? [['การยืนยัน', <VerifiedStatus key="verified" verified by={user.verified_by_label} at={user.verified_at} />] as [string, ReactNode]] : []),
        ['อีเมล', user.email], ['สถานศึกษา', user.university || '—'], ['สมัครเมื่อ', thaiDate(user.created_at)],
        ['ใช้งานล่าสุด', lastSeen(user.last_seen_at)], ['ID', shortId(user.id)],
      ]} />
      {ask === 'verify' ? (
        <Question key={ask} {...about} title={TEXT.member.approve.title} yes="ยืนยัน" onYes={(still) => send('verify', still)}><p>{TEXT.member.approve.note}</p></Question>
      ) : ask === 'delete' ? (
        <Question key={ask} {...about} title="ต้องการลบบัญชีหรือไม่" yes="ลบบัญชี" danger onYes={(still) => send('delete', still)}>
          <p>บัญชีจะเข้าสู่ระบบไม่ได้อีกและหายจากรายชื่อ เกียรติบัตรที่สถาบันออกไปแล้วยังตรวจสอบได้ตามเดิม</p>
        </Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} {...about} title="ต้องการระงับบัญชีหรือไม่" yes="ระงับบัญชี" onYes={(still) => send('suspend', still)}
          reason={{ label: 'เหตุผล (ไม่บังคับ)', value: reason, onChange: setReason }}>
          <p>บัญชีจะเข้าสู่ระบบไม่ได้จนกว่าจะคืนสถานะ ข้อมูลยังอยู่ครบ</p>
        </Question>
      ) : ask === 'restore' ? (
        <Question key={ask} {...about} title="ต้องการคืนสถานะบัญชีหรือไม่" yes="คืนสถานะ" onYes={(still) => send('restore', still)}><p>บัญชีจะกลับมาเข้าสู่ระบบได้ตามปกติ</p></Question>
      ) : (
        <div className="flex flex-col gap-3">
          {canVerify && <Button {...verify} onClick={() => { setAskedAt(rejected); verify.onClick() }}>ยืนยันสถานะ</Button>}
          {canVerify && canTouch && <hr className="my-1 border-rule" />}
          {canTouch && <Button variant="secondary" {...opener(toggle)}>{active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>}
          {canTouch && <Button variant="secondary" className="border-void text-void" {...opener('delete')}>ลบบัญชี</Button>}
        </div>
      )}
    </>
  )
}
