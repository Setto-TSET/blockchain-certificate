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
    <main id="main" className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pb-24 md:px-8">
      <PublicHeader />
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-3xl md:text-4xl">{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
        {/* key: a new search from the header box resets the field to the new query */}
        <SearchBox key={q} defaultValue={q} />
      </div>

      {/* One placeholder until both lists arrive: two skeleton grids that each collapse to their real size pushed the
          lower section around (CLS 0.25 on prod, R0). */}
      {people.isPending || institutions.isPending ? <CardGrid loading error={false} count={0} empty={null}>{null}</CardGrid> : (
        <>
          <section aria-labelledby="people" className="flex flex-col gap-4">
            <h2 id="people" className="font-display text-2xl">แฟ้มสะสมผลงาน{people.data ? ` (${people.data.length})` : ''}</h2>
            <CardGrid loading={false} error={people.isError} count={people.data?.length ?? 0} empty={<p>{nothing}</p>}>
              {people.data?.map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
            </CardGrid>
          </section>

          <section aria-labelledby="orgs" className="flex flex-col gap-4">
            <h2 id="orgs" className="font-display text-2xl">สถาบันที่เข้าร่วม{institutions.data ? ` (${institutions.data.length})` : ''}</h2>
            <CardGrid loading={false} error={institutions.isError} count={institutions.data?.length ?? 0} empty={<p>{nothing}</p>}>
              {institutions.data?.map((i, n) => <InstitutionCard key={i.id} inst={i} index={n} />)}
            </CardGrid>
          </section>
        </>
      )}
    </main>
  )
}
