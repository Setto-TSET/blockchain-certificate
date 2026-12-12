import { usePageTitle } from '../../lib/usePageTitle'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { EDUCATION_LEVEL_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
import { loadPublicPortfolio, type PublicPortfolio } from '../../services/publicPortfolio'
import type { UserRole } from '../auth/session'
import { formatBytes } from '../me/skills'
import { initialOf } from '../../components/ProfileCover'
import { Img } from '../../components/ui/Img'
import { Carousel } from '../../components/ui/Carousel'
import { tilt } from '../../lib/tilt'
import { useReveal } from '../../lib/useReveal'
import { PublicShell } from './PublicShell'

type Cert = PublicPortfolio['certificates'][number]
type Item = PublicPortfolio['items'][number]

/** Shoppe "Profile" (D-064): capsule chips. Max 6 skills keeps the header to two rows on a phone. */
const CHIP = 'max-w-full break-words rounded-full border border-ink px-4 py-1' // background set per row: two bg-* classes would conflict
const MAX_SKILLS = 6
const CARD = 'flex h-full flex-col gap-2 rounded-lg bg-surface p-5 shadow-card'

function CertCard({ c }: { c: Cert }) {
  return (
    <article className={`${CARD} tilt`} {...tilt}>
      <h3 className="font-display text-xl break-words leading-[1.65]!">{c.activity_name}</h3>
      <p className="text-ink-soft">{c.institution_name}</p>
      <p className="text-ink-soft">{thaiDate(c.issued_at)}{c.expires_at ? ` · มีผลถึง ${thaiDate(c.expires_at)}` : ''}</p>
      <Link to={`/verify/${c.id}`} className="mt-auto inline-flex min-h-11 items-center font-medium underline">ตรวจสอบเกียรติบัตร</Link>
    </article>
  )
}

function ItemCard({ i }: { i: Item }) {
  return (
    <article className={`${CARD} tilt`} {...tilt}>
      <h3 className="font-display text-xl break-words leading-[1.65]!">{i.title || 'ผลงานไม่มีชื่อ'}</h3>
      <p className="text-ink-soft">{thaiDate(i.created_at)} · {formatBytes(i.size_bytes)}</p>
      <a href={i.url} target="_blank" rel="noreferrer" className="mt-auto inline-flex min-h-11 items-center font-medium underline">เปิดผลงาน</a>
    </article>
  )
}

/** /p/:slug — a shared portfolio. Data is an allow-list from apps/api public-portfolio (no email, no address). */
export function PublicPortfolioPage() {
  const { slug = '' } = useParams()
  const q = useQuery({ queryKey: ['public-portfolio', slug], queryFn: () => loadPublicPortfolio(slug), retry: false })
  const owner = q.data?.ok ? `${q.data.data.profile.first_name ?? ''} ${q.data.data.profile.last_name ?? ''}`.trim() : ''
  const ready = Boolean(q.data?.ok)
  const certGrid = useReveal<HTMLUListElement>(ready)
  const workGrid = useReveal<HTMLUListElement>(ready)
  usePageTitle(owner ? `${owner} · แฟ้มสะสมผลงาน` : 'แฟ้มสะสมผลงาน')

  if (q.isPending) return <PublicShell><SkeletonPage /></PublicShell>
  if (q.isError) return <PublicShell><FormError code="network_error" /></PublicShell>
  if (!q.data.ok) {
    return (
      <PublicShell>
        <h1 className="font-display text-3xl">ไม่พบแฟ้มสะสมผลงาน</h1>
        <FormError code={q.data.code === 'not_found' ? 'portfolio_not_found' : q.data.code} />
        <Link to="/" className="underline">กลับไปหน้าแรก</Link>
      </PublicShell>
    )
  }

  const { profile: p, certificates, items } = q.data.data
  const name = `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || 'ไม่เปิดเผยชื่อ'
  const roleLabel = USER_ROLE_LABEL[p.role as UserRole] ?? ''
  const about = [roleLabel, p.position, p.university, p.education_level ? EDUCATION_LEVEL_LABEL[p.education_level as keyof typeof EDUCATION_LEVEL_LABEL] : null].filter((s): s is string => Boolean(s))
  const skills = p.skills.slice(0, MAX_SKILLS)
  const moreSkills = p.skills.length - skills.length

  return (
    <PublicShell>
      <header className="flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
        <div className="size-28 shrink-0 overflow-hidden rounded-full border border-ink bg-brand md:size-36">
          {p.avatar_url
            ? <Img src={p.avatar_url} alt="" width={144} height={144} loading="eager" className="size-full object-cover" />
            : <span aria-hidden="true" className="grid size-full place-items-center font-display text-5xl md:text-6xl">{initialOf(name)}</span>}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="text-[2.25rem] break-words md:text-[3rem]">{name}</h1>
          <VerifiedStatus verified={Boolean(p.verified)} by={p.verified_by_label} />
          {about.length > 0 && (
            <ul aria-label="ข้อมูลโดยย่อ" className="flex flex-wrap gap-2">
              {about.map((a, i) => <li key={i} className={`${CHIP} bg-brand`}>{a}</li>)}
            </ul>
          )}
          {skills.length > 0 && (
            <ul aria-label="ทักษะ" className="flex flex-wrap gap-2">
              {skills.map((s, i) => <li key={i} className={`${CHIP} bg-paper`}>{s}</li>)}
              {moreSkills > 0 && <li className={`${CHIP} bg-surface`}>+{moreSkills}</li>}
            </ul>
          )}
          {(p.address || p.phone) && <p>{[p.address, p.phone].filter(Boolean).join(' · ')}</p>}
          {p.bio && <p className="max-w-[60ch] whitespace-pre-line">{p.bio}</p>}
        </div>
      </header>

      <section aria-labelledby="certs" className="flex flex-col gap-4">
        <h2 id="certs" className="font-display text-2xl">เกียรติบัตร</h2>
        {certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้</p>}
        {/* Shoppe "Story + Dots": 3+ certificates scroll; one or two sit in a grid (a carousel of two looks broken). */}
        {certificates.length > 2
          ? <Carousel label="รายการเกียรติบัตร" items={certificates} itemKey={(c) => c.id} renderItem={(c) => <CertCard c={c} />} />
          : certificates.length > 0 && (
            <ul ref={certGrid} className="grid gap-4 sm:grid-cols-2">
              {certificates.map((c) => <li key={c.id}><CertCard c={c} /></li>)}
            </ul>
          )}
      </section>

      <section aria-labelledby="works" className="flex flex-col gap-4">
        <h2 id="works" className="font-display text-2xl">ผลงาน</h2>
        {items.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
        {items.length > 0 && (
          <ul ref={workGrid} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((i) => <li key={i.id}><ItemCard i={i} /></li>)}
          </ul>
        )}
      </section>
    </PublicShell>
  )
}
