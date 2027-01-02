import { useQuery } from '@tanstack/react-query'
import { SkeletonProfile } from '../../components/ui/Skeleton'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { usePageTitle } from '../../lib/usePageTitle'
import { PublicShell } from './PublicShell'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { getPublicInstitution } from '../../services/public'
import { thaiDate } from '../../lib/format'
import { ProfileCover } from '../../components/ProfileCover'
import { LoadError } from './directory'
import { H1 } from './PublicChrome'

/** On a phone a label sits close to its own value; from sm up the two share a line. */
const DT = 'text-ink-soft not-first:mt-3 sm:not-first:mt-0'
/** In the line of text, so every row is as tall as the next; the padding makes the link 44px to press. */
const LINK = 'break-all py-2.5 underline'

/** Public page of an approved institution (/org/:id; /institution/:instId is the members' zone, D-031). */
export function PublicInstitutionPage() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['public', 'institution', id], queryFn: () => getPublicInstitution(id) })
  usePageTitle(q.data?.name ?? 'สถาบันที่เข้าร่วม')
  // Same shape as /p/<unknown slug>: say what was not found and where to look instead (review #14).
  if (q.data === null) {
    return (
      <PublicShell>
        <h1 className={H1}>ไม่พบสถาบัน</h1>
        <FormError code="institution_not_found" />
        <Link to="/search" className="inline-flex min-h-11 items-center self-start underline">ดูรายชื่อสถาบันที่เข้าร่วม</Link>
      </PublicShell>
    )
  }
  const inst = q.data

  return (
    <PublicShell>
      {q.isPending && <SkeletonProfile logo />}
      {q.isError && <LoadError />}
      {inst && (
        <section className="flex flex-col gap-6">
          <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-[14rem_1fr] md:gap-10">
            <div className="aspect-square w-40 overflow-hidden rounded-lg shadow-card md:w-56">
              <ProfileCover name={inst.name} image={inst.logo_url} fit="contain" />
            </div>
            <div className="flex flex-col gap-3">
              <h1 className={`${H1} wrap-anywhere`}>{inst.name}</h1>
              <p className="text-lg text-ink-soft">สถาบันที่เข้าร่วม · {INST_STATUS_LABEL.approved}</p>
            </div>
          </header>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 rounded-lg bg-paper p-6 shadow-card sm:grid-cols-[10rem_1fr] sm:gap-y-5 md:p-8">
            <dt className={DT}>ที่อยู่</dt>
            <dd>{inst.address}</dd>
            {inst.contact_email && <><dt className={DT}>อีเมลติดต่อ</dt><dd><a href={`mailto:${inst.contact_email}`} className={LINK}>{inst.contact_email}</a></dd></>}
            {inst.website && /^https?:\/\//i.test(inst.website) && <><dt className={DT}>เว็บไซต์</dt><dd><a href={inst.website} target="_blank" rel="noopener noreferrer" className={LINK}>{inst.website}</a></dd></>}
            <dt className={DT}>เข้าร่วมเมื่อ</dt>
            <dd>{thaiDate(inst.approved_at)}</dd>
          </dl>
          {/* The one thing a visitor comes here to do gets a real button, not a link inside a sentence (review #13). */}
          <div className="flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card md:flex-row md:items-center md:justify-between md:p-8">
            <p className="max-w-[52ch] text-lg">เกียรติบัตรที่สถาบันนี้ออกบันทึกไว้บนบล็อกเชน หากได้รับไฟล์เกียรติบัตรจากสถาบันนี้ ตรวจสอบได้ด้วยตัวเองโดยไม่ต้องมีบัญชี</p>
            <Link to="/verify" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-primary px-6 font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">ตรวจสอบเกียรติบัตร</Link>
          </div>
          <Link to="/search" className="inline-flex min-h-11 items-center self-start underline">ดูสถาบันอื่นที่เข้าร่วม</Link>
        </section>
      )}
    </PublicShell>
  )
}
