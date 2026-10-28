import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { animate, createScope, onScroll, stagger } from 'animejs'
import { prefersReducedMotion } from '../../lib/motion'
import { listInstitutions, searchPeople } from '../../services/public'
import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'
import { VerifyDemo } from './VerifyDemo'

const STEPS = [
  { title: 'สถาบันออกใบรับรอง', body: 'ลายนิ้วมือไฟล์ของใบรับรองแต่ละใบถูกบันทึกไว้บนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้' },
  { title: 'ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน', body: 'ใบรับรองอยู่รวมกับผลงานที่อัปโหลดเอง พร้อมแชร์ลิงก์ให้ผู้อื่นดู' },
  { title: 'ใครก็ตรวจสอบได้', body: 'อัปโหลดไฟล์ใบรับรอง รูปถ่าย หรือเปิดลิงก์ตรวจสอบ แล้วเห็นผลทันทีโดยไม่ต้องมีบัญชี' },
]
const PREVIEW = 6

function SectionHead({ id, title, more }: { id: string; title: string; more?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
      <h2 id={id} className="font-display text-2xl md:text-3xl">{title}</h2>
      {more && <Link to="/search" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">ดูทั้งหมด</Link>}
    </div>
  )
}

/** Public home (D-031): visitors browse portfolios and member institutions without an account. */
export function HomePage() {
  const root = useRef<HTMLDivElement>(null)
  const [demoReady, setDemoReady] = useState(prefersReducedMotion)
  const institutions = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return
    const scope = createScope({ root }).add(() => {
      // Headline rises out of a mask line by line, then the copy and search arrive.
      animate('[data-line]', { y: ['110%', '0%'], duration: 800, delay: stagger(110), ease: 'out(4)' })
      animate('[data-fade]', { opacity: [0, 1], y: [14, 0], duration: 600, delay: stagger(90, { start: 280 }), ease: 'out(3)' })
      // Lower down, once: the register hairlines rule in and the demo document unfolds, then the seal stamps.
      const once = (target: string) => ({ autoplay: onScroll({ target, enter: 'bottom-=12% top', repeat: false }) })
      animate('[data-rule]', { scaleX: [0, 1], duration: 700, delay: stagger(120), ease: 'out(3)', ...once('[data-steps]') })
      animate('[data-step]', { opacity: [0, 1], y: [16, 0], duration: 600, delay: stagger(120, { start: 150 }), ease: 'out(3)', ...once('[data-steps]') })
      animate('[data-card]', {
        clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)'],
        opacity: [0, 1],
        duration: 900,
        ease: 'out(4)',
        ...once('[data-card]'),
        onComplete: (a) => {
          for (const t of a.targets) (t as HTMLElement).style.clipPath = ''
          setDemoReady(true)
        },
      })
    })
    return () => { scope.revert() }
  }, [])

  const inst = institutions.data ?? []
  const ppl = people.data ?? []

  return (
    <div ref={root} className="mx-auto flex max-w-6xl flex-col px-4 md:px-8">
      <PublicHeader />
      <main id="main" className="flex flex-col">

      <section className="flex flex-col gap-6 py-12 md:py-20">
        <h1 className="font-display text-4xl leading-[1.35] text-balance md:text-6xl">
          <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block">แฟ้มสะสมผลงานและใบรับรอง</span></span>
          <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block">ที่ใครก็ตรวจสอบได้</span></span>
        </h1>
        <p data-fade className="max-w-[52ch] text-lg text-ink-soft">
          ดูแฟ้มสะสมผลงานที่เจ้าของเปิดให้ทุกคน และสถาบันที่เข้าร่วม ใบรับรองทุกใบบันทึกไว้บนบล็อกเชน ไม่ต้องมีบัญชีก็ดูได้
        </p>
        <div data-fade><SearchBox /></div>
      </section>

      <section aria-labelledby="orgs" className="pb-16">
        <SectionHead id="orgs" title="สถาบันที่เข้าร่วม" more={inst.length > PREVIEW} />
        <CardGrid loading={institutions.isPending} error={institutions.isError} count={inst.length} empty={<p>ยังไม่มีสถาบันที่เข้าร่วม</p>}>
          {inst.slice(0, PREVIEW).map((i) => <InstitutionCard key={i.id} inst={i} />)}
        </CardGrid>
      </section>

      <section aria-labelledby="people" className="pb-16">
        <SectionHead id="people" title="แฟ้มสะสมผลงาน" more={ppl.length > PREVIEW} />
        <CardGrid loading={people.isPending} error={people.isError} count={ppl.length}
          empty={<p>ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน <Link to="/register" className="underline">สมัครใช้งาน</Link> แล้วสร้างแฟ้มของคุณเป็นคนแรก</p>}>
          {ppl.slice(0, PREVIEW).map((p) => <PersonCard key={p.slug} person={p} />)}
        </CardGrid>
      </section>

      <section aria-labelledby="how" className="grid items-start gap-12 border-t border-rule py-16 md:grid-cols-[1fr_1fr]" data-steps>
        <div>
          <h2 id="how" className="mb-8 font-display text-2xl md:text-3xl">ทำงานอย่างไร</h2>
          <ol className="flex flex-col gap-8">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-3">
                <span data-rule aria-hidden="true" className="block h-px origin-left bg-ink" />
                <div data-step className="flex flex-col gap-1">
                  <p className="font-mono text-sm text-ink-soft">ขั้นที่ {i + 1}</p>
                  <h3 className="font-display text-xl">{s.title}</h3>
                  <p className="text-ink-soft">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <VerifyDemo ready={demoReady} />
      </section>
      </main>
    </div>
  )
}
