import { DocMarkBadge } from '../../components/CertThumb'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BackButton } from '../../components/BackButton'
import { ProfileMenu } from '../../components/ProfileMenu'
import { MenuButton, ZoneNav } from '../../app/ZoneNav'
import { IdleWatcher } from '../auth/idle'
import { isStaff } from '../auth/session'
import { AuthContext } from '../auth/useAuth'
import { animate, stagger } from 'animejs'
import { ProfileCover, toneAt } from '../../components/ProfileCover'
import { StatusSeal } from '../../components/StatusSeal'
import { thaiDate } from '../../lib/format'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { prefersReducedMotion } from '../../lib/motion'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { Img } from '../../components/ui/Img'
import { NavIcon } from '../../app/navIcons'

/** Wordmark + sign-in links shared by every page a visitor can open without an account. Signed in (D-062): the
 * same pages show ☰ (the zone menu as a drawer) and the account button instead, and keep the idle sign-out running. */
export function PublicHeader() {
  // Context, not useAuth(): public pages also render outside <AuthProvider> (tests, the demo build).
  const profile = useContext(AuthContext)?.profile
  const [drawer, setDrawer] = useState(false)
  const close = useCallback(() => setDrawer(false), [])
  return (
    <>
    {/* Every public page renders this header and a <main id="main">, so the skip link lives here once. */}
    <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
    <header className="flex min-h-20 print:hidden flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
      <div className="flex items-center gap-3">
        {profile && <MenuButton open={drawer} onClick={() => setDrawer((v) => !v)} />}
        <Link to="/" className="inline-flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
          <BrandMark />CertChain
        </Link>
      </div>
      {profile ? (
        <nav aria-label="เมนูสาธารณะ" className="flex items-center gap-x-1 sm:gap-x-2">
          <Link to="/verify" className="hidden min-h-11 items-center px-2 font-medium hover:underline sm:inline-flex sm:px-3">ตรวจสอบเกียรติบัตร</Link>
          <ProfileMenu />
        </nav>
      ) : (
        <nav aria-label="เมนูสาธารณะ" className="flex w-full items-center justify-between gap-x-1 sm:w-auto sm:justify-end sm:gap-x-2">
          <Link to="/verify" className="inline-flex min-h-11 items-center px-2 font-medium hover:underline sm:px-3">ตรวจสอบเกียรติบัตร</Link>
          <Link to="/login" className="inline-flex min-h-11 items-center px-2 font-medium hover:underline sm:px-3">เข้าสู่ระบบ</Link>
          <Link to="/register" className="inline-flex min-h-11 items-center rounded-md border border-ink px-4 font-medium transition-colors duration-150 hover:bg-brand sm:min-h-12 sm:px-5">ลงทะเบียน</Link>
        </nav>
      )}
    </header>
    {profile && <><IdleWatcher /><ZoneNav zone={isStaff(profile.role) ? 'admin' : 'me'} open={drawer} onClose={close} /></>}
    <BackButton />
    </>
  )
}

/** CertChain mark: a seal ring around a chain link, drawn in the Positivus line weight. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className} fill="none">
      <circle cx="16" cy="16" r="14.5" fill="var(--brand)" stroke="var(--ink)" strokeWidth="1.5" />
      <path d="M13.2 18.8l5.6-5.6M11.5 15.6l-1.8 1.8a3.2 3.2 0 004.5 4.5l1.8-1.8M20.5 16.4l1.8-1.8a3.2 3.2 0 00-4.5-4.5l-1.8 1.8" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/** Dark footer with rounded top corners, as in Positivus. */
export function PublicFooter() {
  const signedIn = Boolean(useContext(AuthContext)?.profile)
  return (
    <footer className="on-dark mt-16 print:hidden rounded-t-lg bg-ink px-6 pb-24 pt-10 text-on-dark md:px-14 md:pt-14">
      <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
        <Link to="/" className="inline-flex items-center gap-2 font-display text-2xl font-bold">
          <BrandMark />CertChain
        </Link>
        <nav aria-label="เมนูท้ายหน้า" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/verify" className="inline-flex min-h-11 items-center underline">ตรวจสอบเกียรติบัตร</Link>
          <Link to="/search" className="inline-flex min-h-11 items-center underline">ค้นหา</Link>
          {!signedIn && <>
            <Link to="/register" className="inline-flex min-h-11 items-center underline">ลงทะเบียน</Link>
            <Link to="/login" className="inline-flex min-h-11 items-center underline">เข้าสู่ระบบ</Link>
          </>}
        </nav>
      </div>
      <div className="mt-10 flex flex-col gap-2 border-t border-on-dark/30 pt-6 text-on-dark/80 sm:flex-row sm:justify-between">
        <p>© 2569 CertChain</p>
        <p className="flex gap-4">
          <Link to="/privacy" className="inline-flex min-h-11 items-center underline">นโยบายความเป็นส่วนตัว</Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center underline">เงื่อนไขการใช้งาน</Link>
        </p>
      </div>
    </footer>
  )
}

export function SearchBox({ defaultValue = '', autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  const navigate = useNavigate()
  const field = useRef<HTMLInputElement>(null)
  // Focus on arrival when the page asks for it (programmatic instead of the autoFocus attribute — Sonar S9379).
  useEffect(() => { if (autoFocus) field.current?.focus() }, [autoFocus])
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search')
  }
  return (
    <form role="search" onSubmit={submit} className="flex w-full max-w-xl flex-col gap-2">
      <label htmlFor="q" className="font-medium">ค้นหาแฟ้มสะสมผลงานหรือสถาบัน</label>
      <div className="flex gap-2">
        <input
          ref={field} id="q" name="q" type="search" defaultValue={defaultValue} placeholder="ชื่อ-นามสกุล หรือชื่อสถาบัน"
          className="min-h-12 min-w-0 flex-1 rounded-md border border-ink bg-paper px-4 text-base"
        />
        <button type="submit" className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-medium text-on-dark transition-[background-color,transform] duration-150 ease-out hover:bg-ink-soft active:translate-y-px">
          ค้นหา
        </button>
      </div>
    </form>
  )
}

/** Cards fade up in a short stagger the first time a list has data (public pages only, D-029). */
function useStagger(ready: boolean) {
  const ref = useRef<HTMLUListElement>(null)
  useLayoutEffect(() => {
    if (!ready || !ref.current || prefersReducedMotion()) return
    const a = animate(ref.current.children, { opacity: [0, 1], y: [12, 0], duration: 500, delay: stagger(60), ease: 'out(3)' })
    return () => { a.revert() }
  }, [ready])
  return ref
}

/** Portrait card (D-040): photo or generated cover on top, facts below; lifts onto its block shadow on hover. */
const card = 'group flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-1 hover:shadow-[0_0_0_1px_var(--ink),0_9px_0_1px_var(--ink)]'

export function LoadError() {
  return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
}

export function CardGrid({ loading, error, empty, count, children, wide = false }: { loading: boolean; error: boolean; empty: ReactNode; count: number; children: ReactNode; wide?: boolean }) {
  const ref = useStagger(!loading && count > 0)
  if (loading) return <SkeletonCards gridClass="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4" />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul ref={ref} className={wide ? 'grid gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3' : 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4'}>{children}</ul>
}

/** Wide row card: a small logo beside the facts. The tall poster with a rotating colour read as a status (review #12). */
export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className="group flex h-full items-start gap-4 rounded-lg bg-paper p-4 shadow-card transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-1 hover:shadow-[0_0_0_1px_var(--ink),0_9px_0_1px_var(--ink)]">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md border border-ink bg-surface md:size-20">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={80} height={80} className="size-full object-contain p-2" />
            : <NavIcon zone="me" path="institutions" className="size-8" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium leading-snug">{inst.name}</span>
          <span className="line-clamp-2 text-ink-soft">{inst.address}</span>
          <span className="pt-1 text-ink-soft">เข้าร่วมเมื่อ {thaiDate(inst.approved_at)}</span>
        </span>
      </Link>
    </li>
  )
}

export function PersonCardLink({ person, index = 0 }: { person: PublicPerson; index?: number }) {
  const name = fullName(person)
  const where = person.position ?? [person.education_level && EDUCATION_LEVEL_LABEL[person.education_level], person.university].filter(Boolean).join(' · ')
  return (
      <Link to={`/p/${person.slug}`} className={card}>
        <div className="relative aspect-[4/5] overflow-hidden border-b border-ink">
          <ProfileCover name={name} image={person.avatar_url} tone={toneAt(index)} label="แฟ้มสะสมผลงาน" />
          {person.verified && (
            <span className="absolute right-3 top-3" title={person.verified_by_label ? `ผ่านการยืนยันโดย ${person.verified_by_label}` : 'ผ่านการยืนยัน'}><DocMarkBadge mark="ok" /></span>
          )}
          {person.cert_count > 0 && (
            <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md border border-ink bg-paper px-2 py-0.5 font-medium text-ink">
              <StatusSeal status="verified" size={18} stamp={false} /><span aria-hidden="true">{person.cert_count} ใบ</span><span className="sr-only">{`เกียรติบัตรที่ตรวจสอบได้ ${person.cert_count} ใบ`}</span>
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium leading-snug">{name}</span>
          {where && <span className="line-clamp-2 text-ink-soft">{where}</span>}
          {person.skills && person.skills.length > 0 && (
            <span className="mt-auto flex flex-wrap gap-1 pt-2">
              {person.skills.slice(0, 2).map((sk) => <span key={sk} className="rounded-sm bg-surface px-2 text-ink-soft">{sk}</span>)}
            </span>
          )}
        </div>
      </Link>
  )
}

/** Grid version: the same card as a list item (search page). The carousel wraps `PersonCardLink` in its own slide. */
export function PersonCard({ person, index = 0 }: { person: PublicPerson; index?: number }) {
  return <li><PersonCardLink person={person} index={index} /></li>
}
