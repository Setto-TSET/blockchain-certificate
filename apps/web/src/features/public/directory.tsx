import { DocMarkBadge } from '../../components/CertThumb'
import { useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BackButton } from '../../components/BackButton'
import { ProfileMenu } from '../../components/ProfileMenu'
import { MenuButton, ZoneNav } from '../../app/ZoneNav'
import { IdleWatcher } from '../auth/idle'
import { isStaff } from '../auth/session'
import { AuthContext } from '../auth/useAuth'
import { ProfileCover, toneAt } from '../../components/ProfileCover'
import { StatusSeal } from '../../components/StatusSeal'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { tilt } from '../../lib/tilt'
import { useReveal } from '../../lib/useReveal'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { Img } from '../../components/ui/Img'
import { CountUp } from '../../components/ui/CountUp'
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

/** CertChain mark (D-068): a certificate with a lime seal on a dark tile, two chain blocks linked on the left.
 * Redrawn from the user's banner art in the site palette; public/favicon.svg is the same drawing in hex.
 * Decorative: the "CertChain" text beside it names the link. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="7" fill="var(--ink)" stroke="var(--brand)" strokeOpacity=".35" />
      <path d="M5.75 8.5v15M5.75 14H10" stroke="var(--brand)" strokeWidth="1.5" />
      <rect x="3.5" y="4" width="4.5" height="4.5" rx="1" fill="var(--brand)" />
      <rect x="3.5" y="23.5" width="4.5" height="4.5" rx="1" fill="var(--brand)" />
      <rect x="10" y="7" width="18" height="13" rx="2" fill="var(--paper)" />
      <path d="M13 11h7M13 14h5.5M13 17h4" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="24" cy="20.5" r="5" fill="var(--brand)" stroke="var(--ink)" strokeWidth="1.5" />
      <path d="M21.9 20.6l1.5 1.5 2.8-3" fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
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
          <Link to="/search" className="inline-flex min-h-11 min-w-11 items-center justify-center underline">ค้นหา</Link>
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
  const [params] = useSearchParams()
  const field = useRef<HTMLInputElement>(null)
  // Focus on arrival when the page asks for it (programmatic instead of the autoFocus attribute — Sonar S9379).
  useEffect(() => { if (autoFocus) field.current?.focus() }, [autoFocus])
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    // Keep the chosen tab (on the home page there is none).
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    const tab = params.get('tab')
    if (tab) next.set('tab', tab)
    const query = next.toString()
    navigate(query ? `/search?${query}` : '/search')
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

/** Portrait card (D-040): photo or generated cover on top, facts below; lifts onto its block shadow on hover. */
const card = 'group flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-1 hover:shadow-[0_0_0_1px_var(--ink),0_9px_0_1px_var(--ink)]'

export function LoadError() {
  return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
}

/** Shoppe "Shop" grid (D-064): 2 columns on a phone, 3 on a tablet, 4 on a desktop, for people and institutions alike. */
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4'

export function CardGrid({ loading, error, empty, count, children }: { loading: boolean; error: boolean; empty: ReactNode; count: number; children: ReactNode }) {
  const ref = useReveal<HTMLUListElement>(!loading && count > 0)
  if (loading) return <SkeletonCards gridClass={GRID} />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul ref={ref} className={GRID}>{children}</ul>
}

/** Square-logo tile (D-064, Shoppe "Shop"): the logo on a neutral surface, name and one line of address below.
 * Neutral surface only: a rotating colour read as a status (review #12). */
export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className={`${card} tilt`} {...tilt}>
        <span className="grid aspect-square place-items-center overflow-hidden border-b border-ink bg-surface">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={240} height={240} className="size-full object-contain p-6" />
            : <NavIcon zone="me" path="institutions" className="size-12" />}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="break-words font-medium">{inst.name}</span>
          {inst.address && <span className="line-clamp-1 text-ink-soft">{inst.address}</span>}
        </span>
      </Link>
    </li>
  )
}

export function PersonCardLink({ person, index = 0 }: { person: PublicPerson; index?: number }) {
  const name = fullName(person)
  const where = person.position ?? [person.education_level && EDUCATION_LEVEL_LABEL[person.education_level], person.university].filter(Boolean).join(' · ')
  return (
    <Link to={`/p/${person.slug}`} className={`${card} tilt`} {...tilt}>
      <div className="relative aspect-[4/5] overflow-hidden border-b border-ink">
        <ProfileCover name={name} image={person.avatar_url} tone={toneAt(index)} label="แฟ้มสะสมผลงาน" />
        {person.verified && (
          <span className="absolute right-3 top-3" title={person.verified_by_label ? `ผ่านการยืนยันโดย ${person.verified_by_label}` : 'ผ่านการยืนยัน'}><DocMarkBadge mark="ok" /></span>
        )}
        {person.cert_count > 0 && (
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md border border-ink bg-paper px-2 py-0.5 font-medium text-ink">
            <StatusSeal status="verified" size={18} stamp={false} /><span aria-hidden="true"><CountUp to={person.cert_count} /> ใบ</span><span className="sr-only">{`เกียรติบัตรที่ตรวจสอบได้ ${person.cert_count} ใบ`}</span>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="break-words font-medium">{name}</span>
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
