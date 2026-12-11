import { usePageTitle } from '../../lib/usePageTitle'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { EDUCATION_LEVEL_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
import { loadPublicPortfolio } from '../../services/publicPortfolio'
import type { UserRole } from '../auth/session'
import { formatBytes } from '../me/skills'
import { ProfileCover } from '../../components/ProfileCover'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { PublicShell } from './PublicShell'

/** /p/:slug — a shared portfolio. Data is an allow-list from apps/api public-portfolio (no email, no address). */
export function PublicPortfolioPage() {
  const { slug = '' } = useParams()
  const q = useQuery({ queryKey: ['public-portfolio', slug], queryFn: () => loadPublicPortfolio(slug), retry: false })
  const owner = q.data?.ok ? `${q.data.data.profile.first_name ?? ''} ${q.data.data.profile.last_name ?? ''}`.trim() : ''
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
  const about = [roleLabel, p.position, p.university, p.education_level ? EDUCATION_LEVEL_LABEL[p.education_level as keyof typeof EDUCATION_LEVEL_LABEL] : null].filter(Boolean).join(' · ')

  return (
    <PublicShell>
      <header className="grid items-end gap-6 md:grid-cols-[16rem_1fr] md:gap-10">
        <div className="aspect-[4/5] w-48 overflow-hidden rounded-lg shadow-card md:w-64">
          <ProfileCover name={name} image={p.avatar_url} label="แฟ้มสะสมผลงาน" />
        </div>
        <div className="flex flex-col gap-3">
          <SectionLabel as="h1" className="text-[2.25rem] md:text-[3rem]">{name}</SectionLabel>
          {about && <p className="text-lg text-ink-soft">{about}</p>}
          <VerifiedStatus verified={Boolean(p.verified)} by={p.verified_by_label} />
          {(p.address || p.phone) && <p>{[p.address, p.phone].filter(Boolean).join(' · ')}</p>}
          {p.bio && <p className="max-w-[60ch] whitespace-pre-line">{p.bio}</p>}
          {p.skills.length > 0 && (
            <ul aria-label="ทักษะ" className="flex flex-wrap gap-2">
              {p.skills.map((s) => <li key={s} className="rounded-md border border-ink bg-paper px-3 py-1">{s}</li>)}
            </ul>
          )}
        </div>
      </header>

      <section aria-labelledby="certs" className="flex flex-col gap-3">
        <h2 id="certs" className="font-display text-2xl">เกียรติบัตร</h2>
        {certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้</p>}
        <ul className="flex flex-col gap-2">
          {certificates.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface p-4 shadow-card">
              <div>
                <p className="font-semibold">{c.activity_name}</p>
                <p className="text-ink-soft">{c.institution_name} · {thaiDate(c.issued_at)}{c.expires_at ? ` · มีผลถึง ${thaiDate(c.expires_at)}` : ''}</p>
              </div>
              <Link to={`/verify/${c.id}`} className="inline-flex min-h-11 items-center underline">ตรวจสอบเกียรติบัตร</Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="works" className="flex flex-col gap-3">
        <h2 id="works" className="font-display text-2xl">ผลงาน</h2>
        {items.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface p-4 shadow-card">
              <div>
                <p className="font-semibold">{i.title || 'ผลงานไม่มีชื่อ'}</p>
                <p className="text-ink-soft">{thaiDate(i.created_at)} · {formatBytes(i.size_bytes)}</p>
              </div>
              <a href={i.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">เปิดผลงาน</a>
            </li>
          ))}
        </ul>
      </section>
    </PublicShell>
  )
}
