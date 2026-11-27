import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { listInstitutions, searchPeople } from '../../services/public'
import { CardGrid, InstitutionCard, PersonCard } from './directory'

const PREVIEW = 8

/** Recommended portfolios + member institutions as portrait cards (D-037), shared by every overview page. */
/** `book`: the student home of the thesis book (fig 24) — สถาบันการศึกษา first, then นักเรียน. */
export function DirectoryShowcase({ excludeSlug, excludeInstitution, book = false }: { excludeSlug?: string | null; excludeInstitution?: string; book?: boolean }) {
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })
  const insts = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })
  const ppl = (people.data ?? []).filter((p) => !excludeSlug || p.slug !== excludeSlug)
  const inst = (insts.data ?? []).filter((i) => i.id !== excludeInstitution)

  const peopleSection = (
      <section aria-labelledby="showcase-people" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="showcase-people" className="text-[1.875rem] md:text-[2.25rem]">{book ? 'นักเรียน' : 'แฟ้มสะสมผลงานแนะนำ'}</SectionLabel>
          {ppl.length > PREVIEW && <Link to="/search" className="font-medium underline">ดูทั้งหมด</Link>}
        </div>
        <CardGrid loading={people.isPending} error={people.isError} count={ppl.length} empty={<p>ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน</p>}>
          {ppl.slice(0, PREVIEW).map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
        </CardGrid>
      </section>
  )
  const instSection = (
      <section aria-labelledby="showcase-insts" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="showcase-insts" className="text-[1.875rem] md:text-[2.25rem]">{book ? 'สถาบันการศึกษา' : excludeInstitution ? 'สถาบันอื่นที่เข้าร่วม' : 'สถาบันที่เข้าร่วม'}</SectionLabel>
          {inst.length > PREVIEW && <Link to="/search" className="font-medium underline">ดูทั้งหมด</Link>}
        </div>
        <CardGrid loading={insts.isPending} error={insts.isError} count={inst.length} empty={<p>ยังไม่มีสถาบันอื่นที่เข้าร่วม</p>}>
          {inst.slice(0, PREVIEW).map((i, n) => <InstitutionCard key={i.id} inst={i} index={n} />)}
        </CardGrid>
      </section>
  )
  return <>{book ? <>{instSection}{peopleSection}</> : <>{peopleSection}{instSection}</>}</>
}
