import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { MEMBER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import {
  createInvitation, listInvitations, listMembers, manageMember,
  type CreatedInvitation, type GrantableRole, type Member,
} from '../../services/members'
import { useAuth } from '../auth/useAuth'

const GRANTABLE: GrantableRole[] = ['member', 'issuer', 'admin']
const EXPIRY = [{ h: 24, label: '1 วัน' }, { h: 24 * 7, label: '7 วัน' }, { h: 24 * 30, label: '30 วัน' }] as const
const selectClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'

function InviteDialog({ instId, open, onClose }: { instId: string; open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [role, setRole] = useState<GrantableRole>('member')
  const [uses, setUses] = useState('1')
  const [hours, setHours] = useState<number>(24 * 7)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<CreatedInvitation | null>(null)

  const close = () => { setMade(null); setError(null); onClose() }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(uses)
    if (!Number.isInteger(n) || n < 1 || n > 100) return setError('invalid_input')
    setBusy(true)
    setError(null)
    const r = await createInvitation({ institution_id: instId, member_role: role, max_uses: n, expires_in_hours: hours, email: email.trim() || undefined })
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setMade(r.data)
    await qc.invalidateQueries({ queryKey: ['invitations', instId] })
  }
  const copy = async () => {
    if (!made) return
    try {
      await navigator.clipboard.writeText(made.link)
      notifyResult({ ok: true, data: undefined }, 'คัดลอกลิงก์แล้ว')
    } catch {
      notifyResult({ ok: false, code: 'copy_failed' }, '')
    }
  }

  return (
    <Dialog open={open} title={made ? 'สร้างรหัสเชิญแล้ว' : 'สร้างรหัสเชิญ'} onClose={close}>
      {made ? (
        <div className="flex flex-col gap-4">
          <p>ส่งรหัสหรือลิงก์เชิญนี้ให้คนที่ต้องการเชิญ ใช้ได้ถึง {thaiDate(made.expires_at)} ในบทบาท {MEMBER_ROLE_LABEL[made.member_role]}</p>
          <p className="rounded-md border border-ink bg-brand px-4 py-3 text-center font-mono text-3xl tracking-[0.2em]">{made.code}</p>
          <p className="break-all text-sm text-ink-soft">{made.link}</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void copy()}>คัดลอกลิงก์</Button>
            <Button variant="secondary" onClick={close}>ปิด</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-role" className="font-medium">บทบาทในสถาบัน</label>
            <select id="inv-role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value as GrantableRole)}>
              {GRANTABLE.map((r) => <option key={r} value={r}>{MEMBER_ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <TextField label="จำนวนครั้งที่ใช้ได้" type="number" min={1} max={100} inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value)} />
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-exp" className="font-medium">ใช้ได้นาน</label>
            <select id="inv-exp" className={selectClass} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {EXPIRY.map((x) => <option key={x.h} value={x.h}>{x.label}</option>)}
            </select>
          </div>
          <TextField label="อีเมลของผู้ได้รับเชิญ (ไม่บังคับ)" hint="ถ้าระบุ จะใช้รหัสนี้ได้เฉพาะบัญชีที่ใช้อีเมลนี้" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <FormError code={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}>สร้างรหัสเชิญ</Button>
            <Button type="button" variant="secondary" onClick={close}>ปิด</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** /institution/:instId/members (owner/admin, PROJECT_PLAN §8): members, join requests, roles and invitation codes. */
export function MembersPage() {
  const { instId = '' } = useParams()
  const { profile } = useAuth()
  const qc = useQueryClient()
  const [inviting, setInviting] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const members = useQuery({ queryKey: ['members', instId], queryFn: () => listMembers(instId) })
  const invitations = useQuery({ queryKey: ['invitations', instId], queryFn: () => listInvitations(instId) })

  const act = async (m: Member, action: 'approve' | 'set_role' | 'remove' | 'verify', member_role?: GrantableRole) => {
    setBusy(m.user_id)
    const r = await manageMember({ institution_id: instId, user_id: m.user_id, action, member_role })
    setBusy(null)
    notifyResult(r, action === 'approve' ? 'อนุมัติสมาชิกแล้ว' : action === 'verify' ? `ยืนยันสถานะ ${m.name} แล้ว` : action === 'remove' ? 'ถอดสมาชิกออกแล้ว' : 'เปลี่ยนบทบาทแล้ว')
    if (r.ok) {
      setRemoving(null)
      await qc.invalidateQueries({ queryKey: ['members', instId] })
    }
  }

  const list = members.data ?? []
  const pending = list.filter((m) => m.status === 'pending')
  const active = list.filter((m) => m.status === 'active')

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="สมาชิก" lead="เชิญคนเข้าสถาบัน อนุมัติคำขอเข้าร่วม ยืนยันสถานะสมาชิก และกำหนดว่าใครออกเกียรติบัตรได้ การอนุมัติคำขอเข้าร่วมจะยืนยันสถานะให้ด้วย" actions={<Button onClick={() => setInviting(true)}>สร้างรหัสเชิญ</Button>} />
      {members.isPending && <p>กำลังโหลด…</p>}
      {members.isError && <FormError code="network_error" />}

      {pending.length > 0 && (
        <section aria-labelledby="pending" className="flex flex-col gap-3 rounded-lg bg-brand p-6 shadow-card">
          <h2 id="pending" className="text-[1.625rem]">คำขอเข้าร่วม ({pending.length})</h2>
          <ul className="flex flex-col">
            {pending.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink py-3">
                <span><span className="font-medium">{m.name}</span> <span className="text-sm">{m.email}</span></span>
                <Button loading={busy === m.user_id} onClick={() => void act(m, 'approve')}>อนุมัติสมาชิก</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {members.data && active.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-lg bg-surface p-6 shadow-card">
          <p className="text-lg font-medium">ยังไม่มีสมาชิกคนอื่นในสถาบันนี้</p>
          <p>สร้างรหัสเชิญแล้วส่งให้ครูหรือเจ้าหน้าที่ เพื่อให้เข้าร่วมและออกเกียรติบัตรได้</p>
          <Button onClick={() => setInviting(true)}>สร้างรหัสเชิญ</Button>
        </div>
      )}

      {active.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-paper shadow-card">
          <table className="w-full min-w-[44rem] text-left">
            <thead className="bg-surface">
              <tr><th className="p-4">ชื่อ</th><th className="p-4">บทบาท</th><th className="p-4">สถานะการยืนยัน</th><th className="p-4">เข้าร่วมเมื่อ</th><th className="p-4"><span className="sr-only">การทำรายการ</span></th></tr>
            </thead>
            <tbody>
              {active.map((m) => {
                const locked = m.member_role === 'owner' || m.user_id === profile?.id
                return (
                  <tr key={m.user_id} className="border-t border-ink">
                    <td className="p-4"><span className="font-medium">{m.name}</span><br /><span className="text-sm text-ink-soft">{m.email}</span></td>
                    <td className="p-4">
                      {locked ? MEMBER_ROLE_LABEL[m.member_role] : (
                        <select
                          aria-label={`บทบาทของ ${m.name}`}
                          className={selectClass}
                          value={m.member_role}
                          disabled={busy === m.user_id}
                          onChange={(e) => void act(m, 'set_role', e.target.value as GrantableRole)}
                        >
                          {GRANTABLE.map((r) => <option key={r} value={r}>{MEMBER_ROLE_LABEL[r]}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="p-4">
                      {m.verified_at
                        ? <VerifiedStatus verified by={m.verified_by_label} at={m.verified_at} />
                        : m.user_id !== profile?.id
                          ? <Button variant="secondary" loading={busy === m.user_id} onClick={() => void act(m, 'verify')}>ยืนยันสถานะ</Button>
                          : <VerifiedStatus verified={false} />}
                    </td>
                    <td className="whitespace-nowrap p-4">{thaiDate(m.joined_at)}</td>
                    <td className="p-4">{!locked && <Button variant="secondary" onClick={() => setRemoving(m)}>ถอดออก</Button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <section aria-labelledby="invites" className="flex flex-col gap-3">
        <h2 id="invites" className="text-[1.625rem]">รหัสเชิญที่สร้างไว้</h2>
        {invitations.isPending && <p>กำลังโหลด…</p>}
        {invitations.isError && <FormError code="network_error" />}
        {invitations.data?.length === 0 && <p className="text-ink-soft">ยังไม่มีรหัสเชิญ กด "สร้างรหัสเชิญ" ด้านบนเพื่อเริ่ม</p>}
        {invitations.data && invitations.data.length > 0 && (
          <ul className="flex flex-col">
            {invitations.data.map((i) => {
              const expired = i.expires_at !== null && new Date(i.expires_at) <= new Date()
              const usedUp = i.max_uses !== null && i.used_count >= i.max_uses
              return (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink py-3 last:border-b">
                  <span className="font-mono text-lg tracking-widest">{i.code}</span>
                  <span>{MEMBER_ROLE_LABEL[i.member_role]}{i.email ? ` · ${i.email}` : ''}</span>
                  <span className="text-sm text-ink-soft">ใช้แล้ว {i.used_count}/{i.max_uses ?? '∞'} · {expired ? 'หมดอายุแล้ว' : usedUp ? 'ใช้ครบแล้ว' : `ใช้ได้ถึง ${thaiDate(i.expires_at)}`}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <InviteDialog instId={instId} open={inviting} onClose={() => setInviting(false)} />
      <Dialog open={removing !== null} title="ถอดสมาชิกออก" onClose={() => setRemoving(null)}>
        <p>ถอด {removing?.name} ออกจากสถาบันนี้? คนนี้จะออกเกียรติบัตรในนามสถาบันไม่ได้อีก แต่เกียรติบัตรที่ออกไปแล้วยังมีผลเหมือนเดิม</p>
        <div className="flex flex-wrap gap-3">
          <Button loading={busy === removing?.user_id} onClick={() => removing && void act(removing, 'remove')}>ถอดออก</Button>
          <Button variant="secondary" onClick={() => setRemoving(null)}>ปิด</Button>
        </div>
      </Dialog>
    </section>
  )
}
