import { KeepWords } from '../../components/ui/KeepWords'
import { TimeoutNotice } from '../auth/idle'
import { AuthContext } from '../auth/useAuth'
import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { animate, createScope, onScroll, stagger } from 'animejs'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { prefersReducedMotion } from '../../lib/motion'
import { useReveal } from '../../lib/useReveal'
import { listInstitutions, searchPeople } from '../../services/public'
import { LoadError, PersonCardLink, PublicFooter, PublicHeader, SearchBox } from './directory'
import { Carousel } from '../../components/ui/Carousel'
import { AvatarRail, AvatarRailSkeleton } from '../../components/ui/AvatarRail'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { NavIcon } from '../../app/navIcons'
import { VerifyDemo } from './VerifyDemo'

/** The three-step story. Tones cycle grey → lime → dark like Positivus service cards. */
const STEPS = [
  { title: 'สถาบันออกเกียรติบัตร', body: 'ลายนิ้วมือไฟล์ของเกียรติบัตรแต่ละใบถูกบันทึกไว้บนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้', tone: 'grey' },
  { title: 'ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน', keep: 'แฟ้มสะสมผลงาน', body: 'เกียรติบัตรอยู่รวมกับผลงานที่อัปโหลดเอง พร้อมแชร์ลิงก์ให้ผู้อื่นดู', tone: 'brand' },
  { title: 'ใครก็ตรวจสอบได้', body: 'อัปโหลดไฟล์เกียรติบัตร รูปถ่าย หรือเปิดลิงก์ตรวจสอบ แล้วเห็นผลทันทีโดยไม่ต้องมีบัญชี', tone: 'dark' },
] as const
const STEP_LOOK = {
  grey: { card: 'bg-surface text-ink' },
  brand: { card: 'bg-brand text-ink' },
  dark: { card: 'on-dark bg-deep text-on-dark' },
} as const
/** Each step sits a little lower on wide screens, so the three read as a sequence rather than three equal tiles. */
const STEP_RISE = ['', 'md:mt-12', 'md:mt-24'] as const
/** A carousel costs no height, so it can hold more than the old grid's 8 (spec §3.1). */
const PREVIEW = 12
/** Loading cards laid out like the carousel's first slides. */
const CAROUSEL_SKELETON = 'flex gap-4 overflow-hidden pt-2 pb-4 md:gap-6 [&>li]:w-[85%] [&>li]:shrink-0 sm:[&>li]:w-[45%] md:[&>li]:w-[38%] lg:[&>li]:w-[27%] xl:[&>li]:w-[22%] 2xl:[&>li]:w-[18%]'

function SectionHead({ id, title, lead, more }: { id: string; title: string; lead: string; more?: string }) {
  const ref = useReveal<HTMLDivElement>()
  return (
    <div ref={ref} className="mb-10 flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
      <SectionLabel id={id} className="shrink-0 text-[2.25rem] md:text-[2.5rem]">{title}</SectionLabel>
      <p className="max-w-[48ch]"><KeepWords>{lead}</KeepWords></p>
      {more && <Link to={more} className="inline-flex min-h-11 shrink-0 items-center font-medium underline md:ml-auto">ดูทั้งหมด</Link>}
    </div>
  )
}

/** Public home (D-031): visitors browse portfolios and member institutions without an account. */
export function HomePage({ still = false }: { still?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const [demoReady, setDemoReady] = useState(() => still || prefersReducedMotion())
  const institutions = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })

  useLayoutEffect(() => {
    if (still || prefersReducedMotion()) return
    const scope = createScope({ root }).add(() => {
      // One authored moment: the headline rises out of its mask, then the sample document unfolds and its seal stamps.
      animate('[data-line]', { y: ['110%', '0%'], duration: 800, delay: stagger(110), ease: 'out(4)' })
      animate('[data-fade]', { opacity: [0, 1], y: [14, 0], duration: 600, delay: stagger(90, { start: 280 }), ease: 'out(3)' })
      animate('[data-card]', {
        clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)'],
        opacity: [0, 1],
        duration: 900,
        delay: 450,
        ease: 'out(4)',
        onComplete: (a) => {
          for (const t of a.targets) (t as HTMLElement).style.clipPath = ''
          setDemoReady(true)
        },
      })
      // Lower down, once: the step cards drop onto their block shadows.
      animate('[data-step]', {
        opacity: [0, 1], y: [24, 0], duration: 600, delay: stagger(120), ease: 'out(3)',
        autoplay: onScroll({ target: '[data-steps]', enter: 'bottom-=12% top', repeat: false }),
      })
    })
    return () => { scope.revert() }
  }, [still])

  const inst = institutions.data ?? []
  // Signed in: do not recommend the visitor's own portfolio back to them.
  const me = useContext(AuthContext)?.profile
  const signedIn = Boolean(me)
  const ownSlug = me?.share_slug
  const ppl = (people.data ?? []).filter((p) => p.slug !== ownSlug)

  return (
    <main ref={root} id="main" className="mx-auto flex max-w-[1920px] flex-col px-4 md:px-10 xl:px-16">
      <PublicHeader />
      {!still && <TimeoutNotice />}

      <section className="grid grid-cols-1 items-center gap-12 py-10 md:py-16 lg:grid-cols-[1.05fr_1fr]">
        <div className="flex flex-col gap-7">
          <h1 className="text-[clamp(1.875rem,11vw,2.375rem)] leading-[1.35] sm:text-[2.6875rem] md:text-[3.75rem]">
            {/* The size follows very narrow screens (320px): these lines may not wrap, so they must fit.
                Deliberate line breaks: Thai has no spaces, so the browser would split ผล|งาน mid-phrase. */}
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block whitespace-nowrap">แฟ้มสะสมผลงาน</span></span>
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block whitespace-nowrap">และเกียรติบัตร</span></span>
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]">
              <span data-line className="block whitespace-nowrap"><span className="rounded-sm bg-brand px-2">ที่ใครก็ตรวจสอบได้</span></span>
            </span>
          </h1>
          <p data-fade className="max-w-[48ch] text-lg md:text-xl">
            <KeepWords>ดูแฟ้มสะสมผลงานที่เจ้าของเปิดให้ทุกคน และสถาบันที่เข้าร่วม เกียรติบัตรทุกใบบันทึกไว้บนบล็อกเชน ไม่ต้องมีบัญชีก็ดูได้</KeepWords>
          </p>
          <div data-fade className="flex flex-wrap gap-3">
            <Link to="/verify" className="inline-flex min-h-14 items-center rounded-full bg-primary px-8 text-lg font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">
              {/* Text roll (D-072); the copy that rolls in is hidden from screen readers so the name is read once. */}
              <span className="roll"><span>ตรวจสอบเกียรติบัตร</span><span aria-hidden="true">ตรวจสอบเกียรติบัตร →</span></span>
            </Link>
          </div>
          <div data-fade><SearchBox /></div>
        </div>
        <VerifyDemo ready={demoReady} />
      </section>

      {/* No public portfolio yet: a visitor sees nothing instead of an empty shelf (review #4); the owner keeps the hint. */}
      {(signedIn || people.isPending || people.isError || ppl.length > 0) && (
      <section aria-labelledby="people" className="py-12 md:py-16">
        <SectionHead id="people" title="แฟ้มสะสมผลงานแนะนำ" lead="แฟ้มที่เจ้าของเปิดให้ทุกคนดู กดที่การ์ดเพื่อดูผลงานและเกียรติบัตรที่ตรวจสอบได้" more={ppl.length > PREVIEW ? '/search?tab=people' : undefined} />
        {people.isPending ? <div className="flex flex-col gap-4"><SkeletonCards count={4} gridClass={CAROUSEL_SKELETON} /><div aria-hidden="true" className="h-11" /></div>
          : people.isError ? <LoadError />
          : ppl.length === 0
            ? <p className="text-ink-soft">ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน ตั้งแฟ้มของคุณเป็น "เปิดให้ทุกคน" ได้ที่ <Link to="/me/profile" className="inline-flex min-h-11 items-center underline">ข้อมูลส่วนตัว</Link></p>
            : <Carousel label="แฟ้มสะสมผลงานแนะนำ" items={ppl.slice(0, PREVIEW)} itemKey={(p) => p.slug} renderItem={(p, n) => <PersonCardLink person={p} index={n} />} />}
      </section>
      )}

      <section aria-labelledby="how" className="py-12 md:py-16" data-steps>
        <SectionHead id="how" title="ทำงานอย่างไร" lead="จากสถาบันถึงผู้ตรวจสอบ เกียรติบัตรหนึ่งใบผ่านสามขั้นนี้ และทุกขั้นพิสูจน์ได้ด้วยบล็อกเชน" />
        <ol className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-start">
          {STEPS.map((s, i) => (
            <li key={s.title} data-step className={`flex min-h-[260px] flex-col justify-between gap-8 rounded-lg p-8 shadow-card md:p-10 ${STEP_RISE[i]} ${STEP_LOOK[s.tone].card}`}>
              <span aria-hidden="true" className="font-display text-[3.5rem] leading-none tabular">{String(i + 1).padStart(2, '0')}</span>
              <div className="flex flex-col items-start gap-3">
                <h3 aria-label={`ขั้นที่ ${i + 1} ${s.title}`} className="text-[1.625rem] md:text-[1.75rem]">
                  {'keep' in s ? <>{s.title.slice(0, -s.keep.length)}<span className="whitespace-nowrap">{s.keep}</span></> : s.title}
                </h3>
                <p className="text-lg"><KeepWords>{s.body}</KeepWords></p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="orgs" className="py-12 md:py-16">
        <SectionHead id="orgs" title="สถาบันที่เข้าร่วม" lead="สถาบันที่ผ่านการอนุมัติจากเจ้าหน้าที่ระบบแล้วเท่านั้นจึงออกเกียรติบัตรได้ กดที่โลโก้เพื่อดูรายละเอียด" more={inst.length > 0 ? '/search?tab=institutions' : undefined} />
        {institutions.isPending ? <AvatarRailSkeleton />
          : institutions.isError ? <LoadError />
          : inst.length === 0 ? <p className="text-ink-soft">ยังไม่มีสถาบันที่เข้าร่วม</p>
          : <AvatarRail label="สถาบันที่เข้าร่วม" items={inst.map((i) => ({
              key: i.id, to: `/org/${i.id}`, name: i.name, image: i.logo_url,
              fallback: <NavIcon zone="me" path="institutions" className="size-8" />,
            }))} />}
      </section>


      <section aria-labelledby="cta" className="my-12 flex flex-col items-start gap-6 rounded-lg bg-paper p-8 shadow-card md:my-16 md:p-14">
        <h2 id="cta" className="text-[2rem] md:text-[2.5rem]">มีเกียรติบัตรอยู่ในมือ?</h2>
        <p className="max-w-[52ch] text-lg"><KeepWords>อัปโหลดไฟล์ PDF หรือสแกนคิวอาร์โค้ดบนเกียรติบัตร แล้วรู้ผลในไม่กี่วินาที ไม่ต้องสมัครใช้งาน</KeepWords></p>
        <Link to="/verify" className="inline-flex min-h-14 items-center rounded-full bg-primary px-8 text-lg font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">
          ตรวจสอบเกียรติบัตร
        </Link>
      </section>

      <PublicFooter />
    </main>
  )
}
