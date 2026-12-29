import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { INST_STATUS_LABEL, MEMBER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listMyInstitutions } from '../../services/institutions'
import { listMyRequests, requestJoin } from '../../services/members'
import { listInstitutions } from '../../services/public'
import { useAuth } from '../auth/useAuth'

const card = 'divide-y divide-rule rounded-lg bg-paper shadow-card'
const row = 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 md:px-6'
const GONE = 'สถาบันที่ไม่เปิดให้เข้าร่วมแล้ว'

/**
 * /me/institutions: the institutions I belong to or asked to join, and (D-051) a search over the other approved ones.
 * Until the institution confirms, the account stays a general user.
 */
export function MyInstitutionsPage() {
  const { session, profile } = useAuth()
  const qc = useQueryClient()
  const userId = session?.user.id ?? ''
  const mine = useQuery({ queryKey: ['my-institutions', userId], queryFn: () => listMyInstitutions(userId), enabled: Boolean(userId) })
  const asked = useQuery({ queryKey: ['my-requests', userId], queryFn: () => listMyRequests(userId), enabled: Boolean(userId) })
  const [q, setQ] = useState('')
  const found = useQuery({ queryKey: ['join-search', q.trim()], queryFn: () => listInstitutions(q) })
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const ownsActive = mine.data?.some((i) => i.member_role === 'owner' && i.status !== 'suspended') ?? false
  const staff = profile?.role === 'platform_admin' || profile?.role === 'super_admin'
  // Until both lists are here, a search result could offer to join an institution the person is already in.
  const known = mine.data !== undefined && asked.data !== undefined // a failed refresh keeps the data
  const taken = new Set([...(mine.data ?? []).map((i) => i.id), ...(asked.data ?? []).map((r) => r.institution_id)])
  const others = found.data?.filter((i) => !taken.has(i.id))

  const send = async (button: Element, instId: string, name: string | null, action: 'request' | 'cancel') => {
    setBusy((ids) => new Set(ids).add(instId))
    const done = action === 'request' ? `ส่งคำขอเข้าร่วม ${name} แล้ว รอสถาบันยืนยัน` : name ? `ยกเลิกคำขอเข้าร่วม ${name} แล้ว` : 'ยกเลิกคำขอเข้าร่วมแล้ว'
    const r = notifyResult(await requestJoin(instId, action), done)
    // Whatever the outcome: a failure can mean the institution answered first, and the row is out of date.
    await Promise.all(['my-requests', 'my-institutions'].map((key) => qc.invalidateQueries({ queryKey: [key, userId] })))
    await new Promise((shown) => setTimeout(shown)) // the query cache tells React on a timer
    if (r.ok || !button.isConnected) focusHeading(button) // its row moved or went away
    setBusy((ids) => new Set([...ids].filter((id) => id !== instId)))
  }
  const retry = async (button: Element) => {
    await Promise.all([mine.isError ? mine.refetch() : mine, asked.isError ? asked.refetch() : asked])
    focusHeading(button) // failed again too: a list without data goes back to loading, and the button with it
  }

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="สถาบันของฉัน" />
      <div className="flex flex-col gap-4">
        {(mine.isPending || asked.isPending) && <SkeletonRows />}
        {(mine.isError || asked.isError) && (
          <div className="flex flex-col gap-3">
            <FormError code="network_error" />
            <Button variant="secondary" className="self-start" onClick={(e) => void retry(e.currentTarget)}>ลองอีกครั้ง</Button>
          </div>
        )}
        {known && taken.size === 0 && <p>{staff ? 'คุณยังไม่ได้อยู่ในสถาบันใด' : 'คุณยังไม่ได้อยู่ในสถาบันใด ค้นหาสถาบันด้านล่างแล้วส่งคำขอเข้าร่วม'}</p>}
        {taken.size > 0 && (
          <ul aria-label="สถาบันของฉัน" className={`stagger ${card}`}>
            {mine.data?.map((i) => (
              <li key={i.id} className={row}>
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{i.name}</p>
                  <p className="text-ink-soft">{MEMBER_ROLE_LABEL[i.member_role]} · {INST_STATUS_LABEL[i.status]}</p>
                </div>
                <Link to={`/institution/${i.id}/dashboard`} className="inline-flex min-h-11 shrink-0 items-center self-start font-medium underline sm:self-auto">เปิดสถาบัน</Link>
              </li>
            ))}
            {asked.data?.map((r) => (
              <li key={r.institution_id} className={row}>
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{r.name ?? GONE}</p>
                  <p className="text-ink-soft">รอสถาบันยืนยัน</p>
                </div>
                <Button variant="secondary" className="shrink-0 self-start sm:self-auto" loading={busy.has(r.institution_id)} aria-label={`ยกเลิกคำขอ ${r.name ?? GONE}`}
                  onClick={(e) => void send(e.currentTarget, r.institution_id, r.name, 'cancel')}>ยกเลิกคำขอ</Button>
              </li>
            ))}
          </ul>
        )}
        {!ownsActive && mine.data && (
          <Link to="/institution/register" className="inline-flex min-h-11 w-fit items-center font-medium underline">ลงทะเบียนสถาบัน</Link>
        )}
      </div>

      {!staff && known && (
        <section aria-labelledby="join" className="flex flex-col gap-4">
          <div>
            <h2 id="join" className="text-[1.625rem]">ขอเข้าร่วมสถาบัน</h2>
            <p className="text-ink-soft">เป็นสมาชิกเมื่อสถาบันยืนยันคำขอ</p>
          </div>
          <div className="max-w-xl"><TextField label="ค้นหาสถาบัน" type="search" placeholder="ชื่อสถาบัน" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {found.isPending && <SkeletonRows />}
          {found.isError && <FormError code="network_error" />}
          {others?.length === 0 && <EmptyState title={q.trim() ? `ไม่พบสถาบันอื่นที่ตรงกับ “${q.trim()}”` : 'ยังไม่มีสถาบันอื่นที่เข้าร่วมระบบ'} />}
          {others && others.length > 0 && (
            <ul aria-label="ผลการค้นหาสถาบัน" className={`stagger ${card}`}>
              {others.map((i) => (
                <li key={i.id} className={row}>
                  <div className="flex min-w-0 items-center gap-4">
                    <span className="size-14 shrink-0 overflow-hidden rounded-md border border-rule"><ProfileCover small name={i.name} image={i.logo_url} fit="contain" /></span>
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">{i.name}</p>
                      {i.address && <p className="line-clamp-2 text-ink-soft">{i.address}</p>}
                    </div>
                  </div>
                  <Button variant="secondary" className="shrink-0 self-start sm:self-auto" loading={busy.has(i.id)} aria-label={`ส่งคำขอเข้าร่วม ${i.name}`}
                    onClick={(e) => void send(e.currentTarget, i.id, i.name, 'request')}>ส่งคำขอเข้าร่วม</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}
