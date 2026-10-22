import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { listInstitutions, searchPeople } from '../../services/public'
import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'

export function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const people = useQuery({ queryKey: ['public', 'people', q], queryFn: () => searchPeople(q) })
  const institutions = useQuery({ queryKey: ['public', 'institutions', q], queryFn: () => listInstitutions(q) })
  const nothing = q ? `ไม่พบผลการค้นหา “${q}” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว` : 'ยังไม่มีรายการ'

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pb-16 md:px-8">
      <PublicHeader />
      <main id="main" className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-3xl md:text-4xl">{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
        {/* key: a new search from the header box resets the field to the new query */}
        <SearchBox key={q} defaultValue={q} />
      </div>

      <section aria-labelledby="people" className="flex flex-col gap-4">
        <h2 id="people" className="font-display text-2xl">แฟ้มสะสมผลงาน{people.data ? ` (${people.data.length})` : ''}</h2>
        <CardGrid loading={people.isPending} error={people.isError} count={people.data?.length ?? 0} empty={<p>{nothing}</p>}>
          {people.data?.map((p) => <PersonCard key={p.slug} person={p} />)}
        </CardGrid>
      </section>

      <section aria-labelledby="orgs" className="flex flex-col gap-4">
        <h2 id="orgs" className="font-display text-2xl">สถาบันที่เข้าร่วม{institutions.data ? ` (${institutions.data.length})` : ''}</h2>
        <CardGrid loading={institutions.isPending} error={institutions.isError} count={institutions.data?.length ?? 0} empty={<p>{nothing}</p>}>
          {institutions.data?.map((i) => <InstitutionCard key={i.id} inst={i} />)}
        </CardGrid>
      </section>
      </main>
    </div>
  )
}
