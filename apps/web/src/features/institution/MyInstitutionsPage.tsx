import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DocMarkBadge } from '../../components/CertThumb'
import { ProfileCover, toneAt } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonCards, SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { INST_STATUS_LABEL, MEMBER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listMyInstitutions } from '../../services/institutions'
import { myMembershipStatus, requestJoin } from '../../services/members'
import { listInstitutions } from '../../services/public'
import { useAuth } from '../auth/useAuth'
import { EmptyState } from '../../components/ui/EmptyState'

/**
 * /me/institutions: the institutions I belong to, and (D-051) a search over approved institutions to ask to join.
 * Until the institution confirms, the account stays a general user.
 */
export function MyInstitutionsPage() {
  const { session, profile } = useAuth()
  const qc = useQueryClient()
  const userId = session?.user.id ?? ''
  const mine = useQuery({ queryKey: ['my-institutions', userId], queryFn: () => listMyInstitutions(userId), enabled: Boolean(userId) })
  const status = useQuery({ queryKey: ['my-membership-status', userId], queryFn: () => myMembershipStatus(userId), enabled: Boolean(userId) })
  const [q, setQ] = useState('')
  const found = useQuery({ queryKey: ['join-search', q.trim()], queryFn: () => listInstitutions(q) })
  const [busy, setBusy] = useState<string | null>(null)
  const ownsActive = mine.data?.some((i) => i.member_role === 'owner' && i.status !== 'suspended') ?? false
  const staff = profile?.role === 'platform_admin' || profile?.role === 'super_admin'

  const send = async (instId: string, name: string, action: 'request' | 'cancel') => {
    setBusy(instId)
    const r = await requestJoin(instId, action)
    setBusy(null)
    notifyResult(r, action === 'request' ? `ส่งคำขอเข้าร่วม ${name} แล้ว รอสถาบันยืนยัน` : `ยกเลิกคำขอเข้าร่วม ${name} แล้ว`)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['my-membership-status', userId] })
  }

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="สถาบันของฉัน" />
      <div className="flex flex-col gap-3">
        {mine.isPending && <SkeletonRows />}
        {mine.isError && <FormError code="network_error" />}
        {mine.data?.length === 0 && <p>คุณยังไม่ได้อยู่ในสถาบันใด ค้นหาสถาบันด้านล่างแล้วส่งคำขอเข้าร่วม</p>}
        <ul className="flex flex-col gap-3">
          {mine.data?.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-paper p-4 shadow-card">
              <div>
                <p className="font-semibold">{i.name}</p>
                <p className="text-ink-soft">{MEMBER_ROLE_LABEL[i.member_role]} · {INST_STATUS_LABEL[i.status]}</p>
              </div>
              <Link to={`/institution/${i.id}/dashboard`} className="inline-flex min-h-11 items-center underline">เปิดสถาบัน</Link>
            </li>
          ))}
        </ul>
        {!ownsActive && mine.isSuccess && (
          <Link to="/institution/register" className="inline-flex min-h-11 w-fit items-center rounded-full bg-primary px-4 text-on-primary">ลงทะเบียนสถาบัน</Link>
        )}
      </div>

      {!staff && (
        <section aria-labelledby="join" className="flex flex-col gap-4">
          <div>
            <h2 id="join" className="text-[1.625rem]">ขอเข้าร่วมสถาบัน</h2>
            <p className="text-ink-soft">ครู อาจารย์ หรือนักเรียนของสถาบัน ค้นหาสถาบันแล้วกดส่งคำขอ เมื่อสถาบันยืนยันจะเป็นสมาชิกของสถาบันนั้น</p>
          </div>
          <TextField label="ค้นหาสถาบัน" type="search" placeholder="ชื่อสถาบัน" value={q} onChange={(e) => setQ(e.target.value)} />
          {found.isPending && <SkeletonCards gridClass="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" framed />}
          {found.isError && <FormError code="network_error" />}
          {found.data?.length === 0 && <EmptyState title={q.trim() ? `ไม่พบสถาบันที่ตรงกับ “${q.trim()}”` : 'ยังไม่มีสถาบันที่เข้าร่วมระบบ'} />}
          {found.data && found.data.length > 0 && (
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {found.data.map((i, n) => {
                const st = status.data?.[i.id]
                return (
                  <li key={i.id} className="flex flex-col overflow-hidden rounded-lg bg-paper shadow-card">
                    <div className="relative aspect-[4/3] overflow-hidden border-b border-rule">
                      <ProfileCover name={i.name} image={i.logo_url} fit="contain" tone={toneAt(n + 1)} />
                      <span className="absolute right-2 top-2"><DocMarkBadge mark="ok" /></span>
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-4">
                      <span className="font-medium leading-snug">{i.name}</span>
                      {i.address && <span className="line-clamp-2 text-ink-soft">{i.address}</span>}
                      <div className="mt-auto pt-3">
                        {st === 'active' ? <span className="font-medium">เป็นสมาชิกแล้ว</span>
                          : st === 'pending' ? (
                            <div className="flex flex-col gap-2">
                              <span className="font-medium">รอสถาบันยืนยัน</span>
                              <Button variant="secondary" loading={busy === i.id} onClick={() => void send(i.id, i.name, 'cancel')}>ยกเลิกคำขอ</Button>
                            </div>
                          ) : <Button loading={busy === i.id} onClick={() => void send(i.id, i.name, 'request')}>ส่งคำขอเข้าร่วม</Button>}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}
