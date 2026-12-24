import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { SearchForm } from '../../components/ui/SearchForm'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { thaiDate } from '../../lib/format'
import { focusHeading } from '../../lib/focus'
import { useUrlState } from '../../lib/useUrlState'
import { listAllIssued, type CertStatus } from '../../services/certificates'
import { useAuth } from '../auth/useAuth'
import { AlbumDetail } from './AlbumDetail'
import { coverOf } from '../../lib/cover'
import { activityKey, albumsOf, filterCerts, type Album } from './albums'

const STATUSES = ['', ...Object.keys(CERT_STATUS_LABEL)] as ('' | CertStatus)[]
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-5 gap-y-8'
const primaryLink = 'inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover'
const n = (v: number) => v.toLocaleString('th-TH')

/** /institution/:instId/certificates: albums by activity; ?activity= opens one. Replaces เอกสารที่อัปโหลด and เพิกถอนเกียรติบัตร (D-085). */
export function CertificatesPage() {
  const { instId = '' } = useParams()
  const { memberships } = useAuth()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useUrlState<string>('q', '')
  const [status, setStatus] = useUrlState('status', '', STATUSES)
  const activity = params.get('activity')
  // Always asks again: a certificate still waiting for the blockchain changes status by itself.
  const list = useQuery({ queryKey: ['issued', instId], queryFn: () => listAllIssued(instId), staleTime: 0 })
  const base = `/institution/${instId}/certificates`
  // Opening an album or going back changes only the address, and the link that was pressed goes away with the old view:
  // hand its focus to the heading. A field or anything else that is still there keeps it.
  const was = useRef(activity)
  useEffect(() => {
    if (was.current === activity) return
    was.current = activity
    if (document.activeElement === document.body) document.getElementById('page-heading')?.focus()
  }, [activity])

  const onlyOwn = memberships.find((m) => m.institution_id === instId)?.member_role === 'issuer'
  const inActivity = (list.data ?? []).filter((c) => activity === null || activityKey(c.activity_name) === activityKey(activity))
  const found = filterCerts(inActivity, { q, status })
  const clear = () => {
    // The button pressed disappears with the search, so hand focus to the search box.
    document.getElementById('page-q')?.focus()
    setParams(activity === null ? {} : { activity }, { replace: true })
  }
  const albumLink = (name: string | null) => {
    const next = new URLSearchParams(params)
    if (name === null) next.delete('activity'); else next.set('activity', name)
    return { pathname: base, search: next.toString() }
  }

  return (
    <section className="flex flex-col gap-6">
      {activity !== null && <Link to={albumLink(null)} className="inline-flex min-h-11 w-fit items-center underline">กิจกรรมทั้งหมด</Link>}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand px-5 py-5 md:px-8">
        <div className="min-w-0">
          <h1 id="page-heading" tabIndex={-1} className="wrap-anywhere text-[1.75rem] md:text-[2.25rem]">{activity === null ? 'เกียรติบัตร' : activityKey(activity)}</h1>
          {list.data && <p><span className="font-serif text-4xl italic tabular">{n(found.length)}</span> ใบ</p>}
          {onlyOwn && <p>เฉพาะใบที่คุณออก</p>}
        </div>
        <Link to={`${base}/issue${activity === null ? '' : `?${new URLSearchParams({ activity: activityKey(activity) }).toString().replaceAll('+', '%20')}`}`} className={primaryLink}>
          {activity === null ? 'ออกเกียรติบัตร' : 'ออกเพิ่มในกิจกรรมนี้'}
        </Link>
      </header>

      {list.isPending && <SkeletonCards framed aspect="aspect-[1.4]" gridClass={GRID} />}
      {list.isError && <><FormError code="network_error" /><Button className="w-fit" onClick={(e) => { const button = e.currentTarget; void list.refetch().then((r) => { if (r.isSuccess) focusHeading(button) }) }}>ลองอีกครั้ง</Button></>}
      {list.data && (inActivity.length === 0
        ? activity === null
          ? <EmptyState title="ยังไม่ได้ออกเกียรติบัตร" action={<Link to={`${base}/issue`} className={primaryLink}>ออกเกียรติบัตร</Link>}>เกียรติบัตรที่ออกแล้วจะรวมเป็นกลุ่มตามกิจกรรมที่หน้านี้</EmptyState>
          : <EmptyState title="ไม่พบกิจกรรมนี้">อาจพิมพ์ลิงก์ไม่ครบ หรือคุณไม่มีสิทธิ์เห็นเกียรติบัตรของกิจกรรมนี้ กด "กิจกรรมทั้งหมด" เพื่อกลับไปเลือกใหม่</EmptyState>
        : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <SearchForm label="ค้นหาเกียรติบัตร" placeholder="ชื่อกิจกรรม หรือชื่อผู้รับ" initial={q} onSearch={setQ} />
              <label className="flex items-center gap-2 font-medium">สถานะ
                <select value={status} onChange={(e) => setStatus(e.target.value as '' | CertStatus)} className="min-h-12 rounded-md border border-field bg-paper px-4 text-base">
                  {STATUSES.map((s) => <option key={s} value={s}>{s === '' ? 'ทั้งหมด' : CERT_STATUS_LABEL[s]}</option>)}
                </select>
              </label>
            </div>
            {found.length === 0 && <EmptyState title={q ? `ไม่พบเกียรติบัตรที่ตรงกับ “${q}”` : 'ไม่มีเกียรติบัตรในสถานะนี้'} action={<Button variant="secondary" onClick={clear}>ล้างการค้นหา</Button>} />}
            {activity !== null
              ? <AlbumDetail key={activity} instId={instId} name={activityKey(activity)} certs={found} all={inActivity} view={JSON.stringify([q, status])} />
              : found.length > 0 && <ul aria-label="กิจกรรม" className={`stagger ${GRID} pt-4`}>{albumsOf(found).map((a) => <li key={a.name}><AlbumCard album={a} to={albumLink(a.name)} /></li>)}</ul>}
          </>
        ))}
    </section>
  )
}

/** A stack of sheets with the count on top. The colour comes from the name and means nothing, so the name is always there. */
function AlbumCard({ album, to }: { album: Album; to: { pathname: string; search: string } }) {
  const cover = coverOf(album.name)
  const sheet = 'absolute rounded-md border border-rule'
  const background = `var(--album-${cover})`
  return (
    <Link to={to} className="group flex h-full flex-col gap-3 rounded-lg bg-paper p-4 shadow-card">
      <span aria-hidden="true" className="relative mt-4 block aspect-[1.4] transition-transform duration-150 ease-out group-hover:-translate-y-1">
        <span className={`${sheet} inset-x-5 -top-4 h-3/5 opacity-40`} style={{ background }} />
        <span className={`${sheet} inset-x-2.5 -top-2 h-3/5 opacity-65`} style={{ background }} />
        <span className={`${sheet} inset-0 grid place-content-center font-serif text-6xl italic`} style={{ background, color: `var(--album-${cover}-ink)` }}>{n(album.certs.length)}</span>
      </span>
      <span className="wrap-anywhere text-lg font-medium leading-snug">{album.name}</span>
      <span className="mt-auto text-ink-soft"><span className="tabular">{n(album.certs.length)}</span> ใบ · ล่าสุด {thaiDate(album.latest)}</span>
      {album.note && <span className="font-medium">{CERT_STATUS_LABEL[album.note.status]} {n(album.note.count)} ใบ</span>}
    </Link>
  )
}
