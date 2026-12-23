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
import { SectionLabel } from '../../components/ui/SectionLabel'
import { PublicFooter, PublicHeader } from './directory'

/** Public page of an approved institution (/org/:id; /institution/:instId is the members' zone, D-031). */
export function PublicInstitutionPage() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['public', 'institution', id], queryFn: () => getPublicInstitution(id) })
  usePageTitle(q.data?.name ?? 'สถาบันที่เข้าร่วม')
  // Same shape as /p/<unknown slug>: say what was not found and where to look instead (review #14).
  if (q.data === null) {
    return (
      <PublicShell>
        <h1 className="font-display text-3xl">ไม่พบสถาบัน</h1>
        <FormError code="institution_not_found" />
        <Link to="/search" className="inline-flex min-h-11 items-center self-start underline">ดูรายชื่อสถาบันที่เข้าร่วม</Link>
      </PublicShell>
    )
  }
  const inst = q.data

  return (
    <main id="main" className="mx-auto flex max-w-[1920px] flex-col gap-10 px-4 pb-24 md:px-10 xl:px-16">
      <PublicHeader />
      {q.isPending && <SkeletonProfile logo />}
      {q.isError && <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>}
      {inst && (
        <section className="animate-enter flex flex-col gap-6">
          <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-[14rem_1fr] md:gap-10">
            <div className="aspect-square w-40 overflow-hidden rounded-lg shadow-card md:w-56">
              <ProfileCover name={inst.name} image={inst.logo_url} fit="contain" tone="grey" label="สถาบัน" />
            </div>
            <div className="flex flex-col gap-3">
              <SectionLabel as="h1" className="text-[2.25rem] md:text-[3rem]">{inst.name}</SectionLabel>
              <p className="text-lg text-ink-soft">สถาบันที่เข้าร่วม · {INST_STATUS_LABEL.approved}</p>
            </div>
          </header>
          <dl className="grid grid-cols-1 gap-4 rounded-lg bg-paper p-6 shadow-card sm:grid-cols-[10rem_1fr] md:p-8">
            <dt className="text-ink-soft">ที่อยู่</dt>
            <dd>{inst.address}</dd>
            {inst.contact_email && <><dt className="text-ink-soft">อีเมลติดต่อ</dt><dd><a href={`mailto:${inst.contact_email}`} className="inline-flex min-h-11 items-center break-all underline">{inst.contact_email}</a></dd></>}
            {inst.website && /^https?:\/\//i.test(inst.website) && <><dt className="text-ink-soft">เว็บไซต์</dt><dd><a href={inst.website} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center break-all underline">{inst.website}</a></dd></>}
            <dt className="text-ink-soft">เข้าร่วมเมื่อ</dt>
            <dd>{thaiDate(inst.approved_at)}</dd>
          </dl>
          {/* The one thing a visitor comes here to do gets a real button, not a link inside a sentence (review #13). */}
          <div className="flex flex-col gap-4 rounded-lg border border-field bg-brand/30 p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <p className="max-w-[52ch] text-lg">เกียรติบัตรที่สถาบันนี้ออกบันทึกไว้บนบล็อกเชน หากได้รับไฟล์เกียรติบัตรจากสถาบันนี้ ตรวจสอบได้ด้วยตัวเองโดยไม่ต้องมีบัญชี</p>
            <Link to="/verify" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-primary px-6 font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">ตรวจสอบเกียรติบัตร</Link>
          </div>
          <Link to="/search" className="inline-flex min-h-11 items-center self-start underline">ดูสถาบันอื่นที่เข้าร่วม</Link>
        </section>
      )}
      <PublicFooter />
    </main>
  )
}
