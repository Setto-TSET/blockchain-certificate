import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { StatusPage } from '../../components/StatusPage'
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
  if (q.data === null) return <StatusPage code="404" />
  const inst = q.data

  return (
    <main id="main" className="mx-auto flex max-w-[1240px] flex-col gap-10 px-4 pb-24 md:px-10">
      <PublicHeader />
      {q.isPending && <div aria-busy="true" aria-label="กำลังโหลด" className="h-40 animate-pulse rounded-lg bg-surface-sunk motion-reduce:animate-none" />}
      {q.isError && <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>}
      {inst && (
        <section className="animate-enter flex flex-col gap-6">
          <header className="grid items-end gap-6 md:grid-cols-[14rem_1fr] md:gap-10">
            <div className="aspect-square w-40 overflow-hidden rounded-lg shadow-card md:w-56">
              <ProfileCover name={inst.name} image={inst.logo_url} fit="contain" tone="grey" label="สถาบัน" />
            </div>
            <div className="flex flex-col gap-3">
              <SectionLabel as="h1" className="text-[2.25rem] md:text-[3rem]">{inst.name}</SectionLabel>
              <p className="text-lg text-ink-soft">สถาบันที่เข้าร่วม · {INST_STATUS_LABEL.approved}</p>
            </div>
          </header>
          <dl className="grid gap-4 rounded-lg bg-surface p-6 shadow-card sm:grid-cols-[10rem_1fr] md:p-8">
            <dt className="text-ink-soft">ที่อยู่</dt>
            <dd>{inst.address}</dd>
            {inst.contact_email && <><dt className="text-ink-soft">อีเมลติดต่อ</dt><dd><a href={`mailto:${inst.contact_email}`} className="underline">{inst.contact_email}</a></dd></>}
            {inst.website && /^https?:\/\//i.test(inst.website) && <><dt className="text-ink-soft">เว็บไซต์</dt><dd><a href={inst.website} target="_blank" rel="noopener noreferrer" className="break-all underline">{inst.website}</a></dd></>}
            <dt className="text-ink-soft">เข้าร่วมเมื่อ</dt>
            <dd>{thaiDate(inst.approved_at)}</dd>
          </dl>
          <p className="text-ink-soft">
            เกียรติบัตรที่สถาบันนี้ออกบันทึกไว้บนบล็อกเชน หากได้รับไฟล์เกียรติบัตรจากสถาบันนี้ <Link to="/verify" className="underline">ตรวจสอบเกียรติบัตร</Link> ได้ด้วยตัวเอง
          </p>
        </section>
      )}
      <PublicFooter />
    </main>
  )
}
