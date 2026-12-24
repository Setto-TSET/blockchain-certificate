import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { NavIcon } from '../../app/navIcons'
import { DocMarkBadge } from '../../components/CertThumb'
import { initialOf } from '../../components/ProfileCover'
import { Img } from '../../components/ui/Img'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { coverOf } from '../../lib/cover'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'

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
          className="min-h-12 min-w-0 flex-1 rounded-md border border-field bg-paper px-4 text-base"
        />
        <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">
          ค้นหา
        </button>
      </div>
    </form>
  )
}

const CARD = 'flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card transition-transform duration-150 ease-out hover:-translate-y-0.5'
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4 2xl:grid-cols-5'

export function LoadError() {
  return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
}

export function CardGrid({ loading, error, empty, count, skeletons = 4, children }: { loading: boolean; error: boolean; empty: ReactNode; count: number; skeletons?: number; children: ReactNode }) {
  if (loading) return <SkeletonCards gridClass={GRID} aspect="aspect-square" count={skeletons} />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul className={GRID}>{children}</ul>
}

/** The logo on a neutral surface: a rotating colour read as a status (review #12). */
export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className={CARD}>
        <span className="grid aspect-square place-items-center overflow-hidden border-b border-rule bg-surface">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={240} height={240} className="size-full object-contain p-6" />
            : <NavIcon zone="me" path="institutions" className="size-12" />}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium wrap-anywhere">{inst.name}</span>
          {inst.address && <span className="line-clamp-1 text-ink-soft">{inst.address}</span>}
        </span>
      </Link>
    </li>
  )
}

/** The photo, or the first letter on the portfolio's own colour, which follows its slug and not its place in the list. */
export function PersonCard({ person }: { person: PublicPerson }) {
  const name = fullName(person)
  const where = person.position ?? [person.education_level && EDUCATION_LEVEL_LABEL[person.education_level], person.university].filter(Boolean).join(' · ')
  const cover = coverOf(person.slug)
  return (
    <li>
      <Link to={`/p/${person.slug}`} className={CARD}>
        <span className="relative block aspect-square overflow-hidden border-b border-rule">
          {person.avatar_url
            ? <Img src={person.avatar_url} alt="" width={400} height={400} className="size-full object-cover" />
            : <span aria-hidden="true" data-cover={cover} className="grid size-full place-items-center font-display text-[5.5rem] leading-none" style={{ background: `var(--album-${cover})`, color: `var(--album-${cover}-ink)` }}>{initialOf(name)}</span>}
          {person.verified && (
            <span className="absolute top-3 right-3" title={person.verified_by_label ? `ผ่านการยืนยันโดย ${person.verified_by_label}` : 'ผ่านการยืนยัน'}><DocMarkBadge mark="ok" /></span>
          )}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium wrap-anywhere">{name}</span>
          {where && <span className="line-clamp-2 text-ink-soft">{where}</span>}
          {person.cert_count > 0 && <span className="mt-auto pt-1">เกียรติบัตร {person.cert_count} ใบ</span>}
        </span>
      </Link>
    </li>
  )
}
