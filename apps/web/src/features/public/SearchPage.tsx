import { usePageTitle } from '../../lib/usePageTitle'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { listInstitutions, searchPeople } from '../../services/public'
import { PillTabs } from '../../components/ui/PillTabs'
import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'

type Tab = 'people' | 'institutions'
const isTab = (v: string | null): v is Tab => v === 'people' || v === 'institutions'

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  usePageTitle(q ? `ค้นหา “${q}”` : 'ค้นหา')
  const people = useQuery({ queryKey: ['public', 'people', q], queryFn: () => searchPeople(q) })
  const institutions = useQuery({ queryKey: ['public', 'institutions', q], queryFn: () => listInstitutions(q) })
  const loading = people.isPending || institutions.isPending

  // ?tab= wins; otherwise the tab that has results, people first (spec §3.2).
  const asked = params.get('tab')
  const tab: Tab = isTab(asked) ? asked
    : !loading && !people.isError && (people.data?.length ?? 0) === 0 && (institutions.data?.length ?? 0) > 0 ? 'institutions' : 'people'
  // Push, not replace: Back returns to the previous tab.
  const choose = (next: Tab) => next !== tab && setParams((prev) => { const p = new URLSearchParams(prev); p.set('tab', next); return p }, { viewTransition: true })

  // Each list gets its own hint (review #10); with no query yet, an invitation instead of "(0)" (review #11).
  const noPeople = q ? `ไม่พบแฟ้มสะสมผลงาน “${q}” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว` : 'พิมพ์ชื่อหรือนามสกุลในช่องค้นหาด้านบนเพื่อหาแฟ้มสะสมผลงาน'
  const noInstitutions = q ? `ไม่พบสถาบัน “${q}” ลองค้นด้วยชื่อสถาบันบางส่วน` : 'ยังไม่มีสถาบันที่เข้าร่วม'
  const count = (n: number | undefined) => (q && n !== undefined ? n : null)

  return (
    <main id="main" className="animate-enter mx-auto flex max-w-[1920px] flex-col gap-8 px-4 pb-24 md:px-10 xl:px-16">
      <PublicHeader />
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-3xl md:text-4xl">{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
        {/* key: a new search from the header box resets the field to the new query */}
        <SearchBox key={q} defaultValue={q} />
      </div>

      <PillTabs label="หมวดผลการค้นหา" idPrefix="search" value={tab} onChange={choose} tabs={[
        { key: 'people', label: 'บุคคล', count: count(people.data?.length) },
        { key: 'institutions', label: 'สถาบัน', count: count(institutions.data?.length) },
      ]} />

      <section role="tabpanel" id={`search-panel-${tab}`} aria-labelledby={`search-tab-${tab}`} tabIndex={0} className="flex flex-col gap-4">
        {/* One placeholder until both lists arrive, so the counts and default tab do not jump (CLS, R0). */}
        {loading ? (
          <>
            <p role="status" className="text-ink-soft">{q ? `กำลังค้นหา “${q}”…` : 'กำลังโหลดรายการ…'}</p>
            <CardGrid loading error={false} count={0} empty={null}>{null}</CardGrid>
          </>
        ) : tab === 'people' ? (
          <CardGrid loading={false} error={people.isError} count={people.data?.length ?? 0} empty={<p>{noPeople}</p>}>
            {people.data?.map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
          </CardGrid>
        ) : (
          <CardGrid loading={false} error={institutions.isError} count={institutions.data?.length ?? 0} empty={<p>{noInstitutions}</p>}>
            {institutions.data?.map((i) => <InstitutionCard key={i.id} inst={i} />)}
          </CardGrid>
        )}
      </section>
    </main>
  )
}
