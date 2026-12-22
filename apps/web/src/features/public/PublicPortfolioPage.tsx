import { usePageTitle } from '../../lib/usePageTitle'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { SkeletonProfile } from '../../components/ui/Skeleton'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { EDUCATION_LEVEL_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
import { loadPublicPortfolio, type PublicPortfolio } from '../../services/publicPortfolio'
import type { UserRole } from '../auth/session'
import { formatBytes } from '../me/skills'
import { PillTabs, type PillTab } from '../../components/ui/PillTabs'
import { ProfileHero, STAT_ICON } from '../../components/ProfileHero'
import { useState } from 'react'
import { Carousel } from '../../components/ui/Carousel'
import { tilt } from '../../lib/tilt'
import { useReveal } from '../../lib/useReveal'
import { PublicShell } from './PublicShell'

type Cert = PublicPortfolio['certificates'][number]
type Item = PublicPortfolio['items'][number]
type PortfolioTab = 'certs' | 'works' | 'about'

/** Max 6 skills keeps the header to two rows on a phone (D-064). */
const MAX_SKILLS = 6
const CARD = 'flex h-full flex-col gap-2 rounded-lg bg-surface p-5 shadow-card'

function CertCard({ c }: { c: Cert }) {
  return (
    <article className={`${CARD} tilt`} {...tilt}>
      <h3 className="font-display text-xl break-words">{c.activity_name}</h3>
      <p className="text-ink-soft">{c.institution_name}</p>
      <p className="text-ink-soft">{thaiDate(c.issued_at)}{c.expires_at ? ` · มีผลถึง ${thaiDate(c.expires_at)}` : ''}</p>
      <Link to={`/verify/${c.id}`} className="mt-auto inline-flex min-h-11 items-center font-medium underline">ตรวจสอบเกียรติบัตร</Link>
    </article>
  )
}

function ItemCard({ i }: { i: Item }) {
  return (
    <article className={`${CARD} tilt`} {...tilt}>
      <h3 className="font-display text-xl break-words">{i.title || 'ผลงานไม่มีชื่อ'}</h3>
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
  const [tab, setTab] = useState<PortfolioTab>('certs')
  usePageTitle(owner ? `${owner} · แฟ้มสะสมผลงาน` : 'แฟ้มสะสมผลงาน')

  if (q.isPending) return <PublicShell><SkeletonProfile /></PublicShell>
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

  const hasAbout = Boolean(p.bio || p.address || p.phone || p.email)
  const tabs: PillTab<PortfolioTab>[] = [
    { key: 'certs', label: 'เกียรติบัตร', count: certificates.length },
    { key: 'works', label: 'ผลงาน', count: items.length },
    ...(hasAbout ? [{ key: 'about' as const, label: 'เกี่ยวกับ' }] : []),
  ]
  const panel = (key: PortfolioTab) => ({
    role: 'tabpanel', id: `portfolio-panel-${key}`, 'aria-labelledby': `portfolio-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    // No card around the panel: the certificate and work cards inside carry their own (audit: no nested cards).
    className: 'flex flex-col gap-4',
  }) as const

  return (
    <PublicShell>
      {/* D-068: the same header card the owner sees on /me/profile. */}
      <ProfileHero name={name} avatarUrl={p.avatar_url} status={<VerifiedStatus verified={Boolean(p.verified)} by={p.verified_by_label} />}
        facts={about} skills={skills} moreSkills={moreSkills}
        stats={[
          { label: 'เกียรติบัตร', value: certificates.length, icon: STAT_ICON.certs },
          { label: 'ผลงาน', value: items.length, icon: STAT_ICON.files },
          { label: 'ทักษะ', value: p.skills.length, icon: STAT_ICON.skills },
        ]} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของแฟ้มสะสมผลงาน" idPrefix="portfolio" tabs={tabs} value={tab} onChange={setTab} />
        <div className="min-w-0">
          <section {...panel('certs')}>
            <h2 className="font-display text-2xl">เกียรติบัตร</h2>
            {certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้</p>}
            {/* Shoppe "Story + Dots": 3+ certificates scroll; one or two sit in a grid (a carousel of two looks broken). */}
            {certificates.length > 2
              ? <Carousel label="รายการเกียรติบัตร" items={certificates} itemKey={(c) => c.id} renderItem={(c) => <CertCard c={c} />} />
              : certificates.length > 0 && (
                <ul ref={certGrid} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {certificates.map((c) => <li key={c.id}><CertCard c={c} /></li>)}
                </ul>
              )}
          </section>

          <section {...panel('works')}>
            <h2 className="font-display text-2xl">ผลงาน</h2>
            {items.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
            {items.length > 0 && (
              <ul ref={workGrid} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((i) => <li key={i.id}><ItemCard i={i} /></li>)}
              </ul>
            )}
          </section>

          {hasAbout && (
            <section {...panel('about')}>
              <h2 className="font-display text-2xl">เกี่ยวกับ</h2>
              {p.bio && <p className="max-w-[60ch] whitespace-pre-line">{p.bio}</p>}
              {(p.address || p.phone) && <p>{[p.address, p.phone].filter(Boolean).join(' · ')}</p>}
              {p.email && <p><a className="underline underline-offset-4" href={`mailto:${p.email}`}>{p.email}</a></p>}
            </section>
          )}
        </div>
      </div>
    </PublicShell>
  )
}
