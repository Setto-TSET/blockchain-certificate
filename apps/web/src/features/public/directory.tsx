import { useLayoutEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { animate, stagger } from 'animejs'
import { thaiDate } from '../../lib/format'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { prefersReducedMotion } from '../../lib/motion'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'

/** Wordmark + sign-in links shared by every page a visitor can open without an account. */
export function PublicHeader() {
  return (
    <header className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 border-b border-rule">
      {/* Every public page renders this header and a <main id="main">, so the skip link lives here once. */}
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <Link to="/" className="inline-flex min-h-11 items-center font-display text-xl">CertChain</Link>
      <nav aria-label="เมนูสาธารณะ" className="flex flex-wrap items-center gap-1">
        <Link to="/verify" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">ตรวจสอบใบรับรอง</Link>
        <Link to="/login" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">เข้าสู่ระบบ</Link>
        <Link to="/register" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">สมัครใช้งาน</Link>
      </nav>
    </header>
  )
}

export function SearchBox({ defaultValue = '', autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  const navigate = useNavigate()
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
          id="q" name="q" type="search" defaultValue={defaultValue} autoFocus={autoFocus} placeholder="ชื่อ-นามสกุล หรือชื่อสถาบัน"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-rule bg-surface px-3 text-base transition-[border-color] duration-150 focus:border-ink"
        />
        <button type="submit" className="inline-flex min-h-11 items-center rounded-md bg-ink px-5 font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-ink-soft active:scale-[.98]">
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

const card = 'flex h-full flex-col gap-1 rounded-lg border border-rule bg-surface p-5 transition-[border-color,box-shadow] duration-150 hover:border-ink-soft hover:shadow-card'

export function CardGrid({ loading, error, empty, count, children }: { loading: boolean; error: boolean; empty: ReactNode; count: number; children: ReactNode }) {
  const ref = useStagger(!loading && count > 0)
  if (loading) {
    return (
      <ul aria-busy="true" aria-label="กำลังโหลด" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <li key={i} className="h-32 animate-pulse rounded-lg bg-surface-sunk motion-reduce:animate-none" />)}
      </ul>
    )
  }
  if (error) return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul ref={ref} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>
}

export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className={card}>
        <span className="font-display text-lg">{inst.name}</span>
        <span className="text-ink-soft">{inst.address}</span>
        <span className="mt-auto pt-2 text-sm text-ink-soft">เข้าร่วมเมื่อ {thaiDate(inst.approved_at)}</span>
      </Link>
    </li>
  )
}

export function PersonCard({ person }: { person: PublicPerson }) {
  const name = fullName(person)
  const where = person.position ?? [person.education_level && EDUCATION_LEVEL_LABEL[person.education_level], person.university].filter(Boolean).join(' · ')
  return (
    <li>
      <Link to={`/p/${person.slug}`} className={`${card} flex-row items-start gap-4`}>
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-sunk font-display text-xl">{name.replace(/^[เแโใไ]/, '').slice(0, 1)}</span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-display text-lg">{name}</span>
          {where && <span className="text-ink-soft">{where}</span>}
          <span className="text-sm text-ink-soft">ใบรับรอง {person.cert_count} ใบ</span>
        </span>
      </Link>
    </li>
  )
}
