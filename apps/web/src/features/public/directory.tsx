import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { NavIcon } from '../../app/navIcons'
import { DocMarkBadge } from '../../components/CertThumb'
import { initialOf } from '../../components/ProfileCover'
import { Img } from '../../components/ui/Img'
import { SkeletonCards, SkeletonRows } from '../../components/ui/Skeleton'
import { coverOf } from '../../lib/cover'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'

export function SearchBox({ defaultValue = '' }: { defaultValue?: string }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    // A new search keeps the chosen tab.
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
          id="q" name="q" type="search" defaultValue={defaultValue} placeholder="ชื่อ-นามสกุล หรือชื่อสถาบัน"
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

/** `rows`: one panel of lines instead of cards. */
export function CardGrid({ rows = false, loading, error, empty, count, children }: { rows?: boolean; loading: boolean; error: boolean; empty: ReactNode; count: number; children: ReactNode }) {
  if (loading) return rows ? <SkeletonRows rows={3} /> : <SkeletonCards gridClass={GRID} aspect="aspect-square" />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul className={`stagger ${rows ? 'divide-y divide-rule overflow-hidden rounded-lg bg-paper shadow-card' : GRID}`}>{children}</ul>
}

/** One line of the list of institutions: the logo beside the name, so one without a logo leaves no empty tile. */
export function InstitutionRow({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className="flex items-center gap-4 p-4 transition-colors duration-150 hover:bg-surface focus-visible:-outline-offset-4 md:px-6">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md border border-rule bg-surface">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={56} height={56} className="size-full object-contain p-1" />
            : <NavIcon zone="me" path="institutions" className="size-7" />}
        </span>
        <span className="grid min-w-0 flex-1 gap-x-8 md:grid-cols-2 md:items-center">
          <span className="font-medium wrap-anywhere">{inst.name}</span>
          {inst.address && <span className="text-ink-soft wrap-anywhere">{inst.address}</span>}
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
            <span className="absolute top-3 right-3"><DocMarkBadge mark="ok" label={person.verified_by_label ? `ผ่านการยืนยันโดย ${person.verified_by_label}` : undefined} /></span>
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
