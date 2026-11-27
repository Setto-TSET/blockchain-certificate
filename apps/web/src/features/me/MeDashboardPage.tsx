import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { StatCard } from '../../components/ui/StatCard'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { listInstitutions, searchPeople } from '../../services/public'
import { CardGrid, InstitutionCard, PersonCard, SearchBox } from '../public/directory'
import { useAuth } from '../auth/useAuth'

const PREVIEW = 8

/** /me/dashboard: the signed-in home — a short summary of my portfolio, then other people's portfolios and member institutions as portrait cards. */
export function MeDashboardPage() {
  const { profile } = useAuth()
  const userId = profile?.id ?? ''
  const certs = useQuery({ queryKey: ['received', userId], queryFn: () => listReceived(userId), enabled: Boolean(userId) })
  const items = useQuery({ queryKey: ['portfolio', userId], queryFn: () => listPortfolio(userId), enabled: Boolean(userId) })
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })
  const insts = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })

  // My own card is not a recommendation for me.
  const others = (people.data ?? []).filter((p) => p.slug !== profile?.share_slug)
  const inst = insts.data ?? []
  const verified = (certs.data ?? []).filter((c) => c.status === 'verified').length

  return (
    <section className="flex flex-col gap-12">
      <header className="flex flex-col gap-6">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">สวัสดี, {profile?.first_name ?? ''}</SectionLabel>
        <div className="grid gap-5 sm:grid-cols-3">
          <StatCard tone="brand" label="ใบรับรองที่ตรวจสอบได้" value={verified} note={<Link to="../documents" relative="path" className="underline">ดูแฟ้มสะสมผลงาน</Link>} />
          <StatCard label="ผลงานที่อัปโหลด" value={items.data?.length ?? 0} note={<Link to="../upload" relative="path" className="underline">อัปโหลดผลงาน</Link>} />
          <StatCard tone="dark" label="ความเป็นส่วนตัวของแฟ้ม" value={profile?.visibility === 'public' ? 'ทุกคน' : profile?.visibility === 'link_only' ? 'มีลิงก์' : 'เฉพาะฉัน'} note={<Link to="../profile" relative="path" className="underline">ตั้งค่าความเป็นส่วนตัว</Link>} />
        </div>
        <SearchBox />
      </header>

      <section aria-labelledby="me-people" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="me-people" className="text-[1.875rem] md:text-[2.25rem]">แฟ้มสะสมผลงานแนะนำ</SectionLabel>
          {others.length > PREVIEW && <Link to="/search" className="font-medium underline">ดูทั้งหมด</Link>}
        </div>
        <CardGrid loading={people.isPending} error={people.isError} count={others.length} empty={<p>ยังไม่มีแฟ้มสะสมผลงานของคนอื่นที่เปิดให้ทุกคน</p>}>
          {others.slice(0, PREVIEW).map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
        </CardGrid>
      </section>

      <section aria-labelledby="me-insts" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="me-insts" className="text-[1.875rem] md:text-[2.25rem]">สถาบันที่เข้าร่วม</SectionLabel>
          {inst.length > PREVIEW && <Link to="/search" className="font-medium underline">ดูทั้งหมด</Link>}
        </div>
        <CardGrid loading={insts.isPending} error={insts.isError} count={inst.length} empty={<p>ยังไม่มีสถาบันที่เข้าร่วม</p>}>
          {inst.slice(0, PREVIEW).map((i, n) => <InstitutionCard key={i.id} inst={i} index={n} />)}
        </CardGrid>
      </section>
    </section>
  )
}
