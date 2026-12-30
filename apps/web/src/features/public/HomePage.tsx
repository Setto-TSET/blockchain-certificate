import { useQuery } from '@tanstack/react-query'
import { useCallback, useContext, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { KeepWords } from '../../components/ui/KeepWords'
import { listInstitutions, searchPeople } from '../../services/public'
import { TimeoutNotice } from '../auth/idle'
import { AuthContext } from '../auth/useAuth'
import { CardGrid, InstitutionRow, PersonCard } from './directory'
import { HeroCertificate, wants3D } from './HeroCertificate'
import { PAGE } from './PublicChrome'
import { PublicShell } from './PublicShell'
import { StatusLegend } from './StatusLegend'
import { useVisit } from './useVisit'
import { VerifyTool } from './VerifyTool'

const STEPS = [
  { title: 'สถาบันออกเกียรติบัตร', body: 'ลายนิ้วมือไฟล์ของเกียรติบัตรแต่ละใบถูกบันทึกไว้บนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้' },
  { title: 'ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน', body: 'เกียรติบัตรอยู่รวมกับผลงานที่อัปโหลดเอง พร้อมแชร์ลิงก์ให้ผู้อื่นดู' },
  { title: 'ใครก็ตรวจสอบได้', body: 'อัปโหลดไฟล์เกียรติบัตร รูปถ่าย หรือเปิดลิงก์ตรวจสอบ แล้วเห็นผลทันทีโดยไม่ต้องมีบัญชี' },
]
const PEOPLE = 8
const ORGS = 6

function Section({ id, title, more, children }: { id: string; title: string; more?: string | false; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6">
        <h2 id={id} className="text-2xl font-semibold"><KeepWords>{title}</KeepWords></h2>
        {more && <Link to={more} aria-label={`ดูทั้งหมด: ${title}`} className="inline-flex min-h-11 items-center font-medium underline">ดูทั้งหมด</Link>}
      </div>
      {children}
    </section>
  )
}

/** Public home (D-031): check a certificate first, then browse portfolios and institutions, all without an account. */
export function HomePage() {
  const institutions = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })
  // Signed in: do not recommend the visitor's own portfolio back to them.
  const me = useContext(AuthContext)?.profile
  const ppl = (people.data ?? []).filter((p) => p.slug !== me?.share_slug)
  const inst = institutions.data ?? []
  const visit = useVisit()
  const [show3D, setShow3D] = useState(wants3D)
  const no3D = useCallback(() => setShow3D(false), [])

  return (
    <PublicShell bleed>
      <TimeoutNotice />
      <VerifyTool key={visit} art={show3D ? (state) => <HeroCertificate {...state} onFail={no3D} /> : undefined}>
        <div className={`${PAGE} flex flex-col gap-14 py-12`}>
          <StatusLegend />
          <section aria-labelledby="how" className="grid gap-x-12 gap-y-6 border-y border-rule py-10 lg:grid-cols-[1fr_2fr]">
            <h2 id="how" className="text-2xl font-semibold">ทำงานอย่างไร</h2>
            <ol className="stagger flex flex-col gap-8">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-6">
                  <span aria-hidden="true" className="w-8 shrink-0 font-serif text-5xl leading-none text-primary italic">{i + 1}</span>
                  <div>
                    <h3 className="text-xl font-semibold"><KeepWords>{s.title}</KeepWords></h3>
                    <p className="text-ink-soft"><KeepWords>{s.body}</KeepWords></p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {/* No public portfolio yet: a visitor sees nothing instead of an empty shelf (review #4); a member keeps the hint. */}
          {(me || people.isPending || people.isError || ppl.length > 0) && (
            <Section id="people" title="แฟ้มสะสมผลงานแนะนำ" more={ppl.length > PEOPLE && '/search?tab=people'}>
              <CardGrid loading={people.isPending} error={people.isError} count={ppl.length}
                empty={<p>ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน ตั้งแฟ้มของคุณเป็น “เปิดให้ทุกคน” ได้ที่ <Link to="/me/profile" className="inline-flex min-h-11 items-center underline">ข้อมูลส่วนตัว</Link></p>}>
                {ppl.slice(0, PEOPLE).map((p) => <PersonCard key={p.slug} person={p} />)}
              </CardGrid>
            </Section>
          )}
          <Section id="orgs" title="สถาบันที่เข้าร่วม" more={inst.length > ORGS && '/search?tab=institutions'}>
            <CardGrid rows loading={institutions.isPending} error={institutions.isError} count={inst.length} empty={<p>ยังไม่มีสถาบันที่เข้าร่วม</p>}>
              {inst.slice(0, ORGS).map((i) => <InstitutionRow key={i.id} inst={i} />)}
            </CardGrid>
          </Section>
        </div>
      </VerifyTool>
    </PublicShell>
  )
}
