import { usePageTitle } from '../../lib/usePageTitle'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { listInstitutions, searchPeople } from '../../services/public'
import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'

export function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  usePageTitle(q ? `ค้นหา “${q}”` : 'ค้นหา')
  const people = useQuery({ queryKey: ['public', 'people', q], queryFn: () => searchPeople(q) })
  const institutions = useQuery({ queryKey: ['public', 'institutions', q], queryFn: () => listInstitutions(q) })
  // Each list gets its own hint (review #10); with no query yet, an invitation instead of "(0)" (review #11).
  const noPeople = q ? `ไม่พบแฟ้มสะสมผลงาน “${q}” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว` : 'พิมพ์ชื่อหรือนามสกุลในช่องค้นหาด้านบนเพื่อหาแฟ้มสะสมผลงาน'
  const noInstitutions = q ? `ไม่พบสถาบัน “${q}” ลองค้นด้วยชื่อสถาบันบางส่วน` : 'ยังไม่มีสถาบันที่เข้าร่วม'
  const count = (n: number | undefined) => (n === undefined || (!q && n === 0) ? '' : ` (${n})`)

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
      {people.isPending || institutions.isPending ? (
        <div className="flex flex-col gap-4">
          <p role="status" className="text-ink-soft">{q ? `กำลังค้นหา “${q}”…` : 'กำลังโหลดรายการ…'}</p>
          <CardGrid loading error={false} count={0} empty={null}>{null}</CardGrid>
        </div>
      ) : (
        <>
          <section aria-labelledby="people" className="flex flex-col gap-4">
            <h2 id="people" className="font-display text-2xl">แฟ้มสะสมผลงาน{count(people.data?.length)}</h2>
            <CardGrid loading={false} error={people.isError} count={people.data?.length ?? 0} empty={<p>{noPeople}</p>}>
              {people.data?.map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
            </CardGrid>
          </section>

          <section aria-labelledby="orgs" className="flex flex-col gap-4">
            <h2 id="orgs" className="font-display text-2xl">สถาบันที่เข้าร่วม{count(institutions.data?.length)}</h2>
            <CardGrid wide loading={false} error={institutions.isError} count={institutions.data?.length ?? 0} empty={<p>{noInstitutions}</p>}>
              {institutions.data?.map((i) => <InstitutionCard key={i.id} inst={i} />)}
            </CardGrid>
          </section>
        </>
      )}
    </main>
  )
}
