import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LoadError } from '../../components/ui/LoadError'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { lastSeen } from '../../lib/memberStatus'
import { notifyResult } from '../../lib/notify'
import { getUser, manageUser, setUserSuspended, shortId, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { MemberPill } from './MemberPill'
import { Face, Facts } from './parts'
import { Question, useAsk } from './Question'
import { TEXT } from './RequestDetail'

type Act = 'verify' | 'suspend' | 'delete'

/** One account, also one that is not on the page of the list that is shown (`row`: the one that is). */
export function UserPanel({ id, row, ensure, onClose, onDeleted }: {
  id: string | null; row?: AdminUser; ensure: () => Promise<boolean>; onClose: () => void; onDeleted: () => void
}) {
  const q = useQuery({ queryKey: ['admin-users', 'one', id], queryFn: () => getUser(id!), enabled: id !== null, placeholderData: row })
  return (
    <Dialog side open={id !== null} title={q.data?.name ?? 'ข้อมูลสมาชิก'} onClose={onClose}>
      {q.data ? <Account key={q.data.id} user={q.data} ensure={ensure} onDeleted={onDeleted} />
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

  const send = async (act: Act, still: () => boolean) => {
    if (!(await ensure())) return 'reauth_required'
    if (!still()) return null // the panel was closed while the identity was checked: that was the answer
    const r = act === 'suspend' ? await setUserSuspended(user.id, active, reason.trim() || undefined)
      : await manageUser(act === 'delete' ? { action: 'delete', user_id: user.id } : { action: 'verify', user_id: user.id, approve: true })
    if (!r.ok) {
      if (r.code === 'not_found') void qc.invalidateQueries({ queryKey: ['admin-users'] }) // the panel then says the account is gone
      return r.code
    }
    notifyResult(r, { verify: 'ยืนยันสถานะสมาชิกแล้ว', suspend: active ? 'ระงับบัญชีแล้ว' : 'คืนสถานะบัญชีแล้ว', delete: 'ลบบัญชีแล้ว' }[act])
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    if (act === 'delete') { if (still()) onDeleted(); void qc.invalidateQueries({ queryKey: ['admin-users', 'page'] }); return null }
    // Awaited, so the panel never shows the old state with its buttons again.
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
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
        ...(user.verified_at ? [['การยืนยัน', <VerifiedStatus verified by={user.verified_by_label} at={user.verified_at} />] as [string, ReactNode]] : []),
        ['อีเมล', user.email], ['สถานศึกษา', user.university || '—'], ['สมัครเมื่อ', thaiDate(user.created_at)],
        ['ใช้งานล่าสุด', lastSeen(user.last_seen_at)], ['ID', shortId(user.id)],
      ]} />
      {ask === 'verify' ? (
        <Question key={ask} title={TEXT.member.approve.title} yes="ยืนยัน" onNo={close} onYes={(still) => send('verify', still)}><p>{TEXT.member.approve.note}</p></Question>
      ) : ask === 'delete' ? (
        <Question key={ask} title="ต้องการลบบัญชีหรือไม่" yes="ลบบัญชี" danger onNo={close} onYes={(still) => send('delete', still)}>
          <p>บัญชีจะเข้าสู่ระบบไม่ได้อีกและหายจากรายชื่อ เกียรติบัตรที่สถาบันออกไปแล้วยังตรวจสอบได้ตามเดิม</p>
        </Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} title={active ? 'ต้องการระงับบัญชีหรือไม่' : 'ต้องการคืนสถานะบัญชีหรือไม่'} yes={active ? 'ระงับบัญชี' : 'คืนสถานะ'} onNo={close} onYes={(still) => send('suspend', still)}
          reason={active ? { label: 'เหตุผล (ไม่บังคับ)', value: reason, onChange: setReason } : undefined}>
          <p>{active ? 'บัญชีจะเข้าสู่ระบบไม่ได้จนกว่าจะคืนสถานะ ข้อมูลยังอยู่ครบ' : 'บัญชีจะกลับมาเข้าสู่ระบบได้ตามปกติ'}</p>
        </Question>
      ) : (
        <div className="flex flex-col gap-3">
          {canVerify && <Button {...opener('verify')}>ยืนยันสถานะ</Button>}
          {canVerify && canTouch && <hr className="my-1 border-rule" />}
          {canTouch && <Button variant="secondary" {...opener('suspend')}>{active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>}
          {canTouch && <Button variant="secondary" className="border-void text-void" {...opener('delete')}>ลบบัญชี</Button>}
        </div>
      )}
    </>
  )
}
