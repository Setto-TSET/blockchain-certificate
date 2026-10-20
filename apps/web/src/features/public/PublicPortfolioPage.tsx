import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { StatusPage } from '../../components/StatusPage'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { fullName, getPublicPortfolio } from '../../services/public'
import { PublicHeader, thaiDate } from './directory'

/** Shared portfolio (/p/:slug) as a visitor sees it: no email, address or files (D-030). */
export function PublicPortfolioPage() {
  const { slug = '' } = useParams()
  const q = useQuery({ queryKey: ['public', 'portfolio', slug], queryFn: () => getPublicPortfolio(slug) })
  if (q.data === null) return <StatusPage code="404" />
  const p = q.data
  const where = p && (p.position ?? [p.education_level && EDUCATION_LEVEL_LABEL[p.education_level], p.university].filter(Boolean).join(' · '))

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-10 px-4 pb-16 md:px-8">
      <PublicHeader />
      {q.isPending && <div aria-busy="true" aria-label="กำลังโหลด" className="h-40 animate-pulse rounded-lg bg-surface-sunk motion-reduce:animate-none" />}
      {q.isError && <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>}
      {p && (
        <div className="animate-enter flex flex-col gap-10">
          <section className="flex flex-col gap-3">
            <p className="text-ink-soft">แฟ้มสะสมผลงาน</p>
            <h1 className="font-display text-4xl">{fullName(p)}</h1>
            {where && <p className="text-lg text-ink-soft">{where}</p>}
            {p.bio && <p className="max-w-[60ch]">{p.bio}</p>}
            {p.skills && p.skills.length > 0 && (
              <ul aria-label="ทักษะ" className="flex flex-wrap gap-2">
                {p.skills.map((s) => <li key={s} className="rounded-sm bg-surface-sunk px-2 py-1 text-sm">{s}</li>)}
              </ul>
            )}
          </section>

          <section aria-labelledby="certs" className="flex flex-col gap-3">
            <h2 id="certs" className="font-display text-2xl">ใบรับรอง ({p.certificates.length})</h2>
            {p.certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีใบรับรองที่แสดงในแฟ้มนี้</p>}
            <ul className="flex flex-col gap-2">
              {p.certificates.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rule bg-surface p-4">
                  <div>
                    <p className="font-semibold">{c.activity_name}</p>
                    <p className="text-ink-soft"><Link to={`/org/${c.institution_id}`} className="underline-offset-4 hover:underline">{c.institution_name}</Link> · {thaiDate(c.issued_at)}</p>
                  </div>
                  <Link to={`/verify/${c.id}`} className="inline-flex min-h-11 items-center underline">ตรวจสอบใบรับรอง</Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="works" className="flex flex-col gap-3">
            <h2 id="works" className="font-display text-2xl">ผลงาน ({p.works.length})</h2>
            {p.works.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
            <ul className="flex flex-col gap-2">
              {p.works.map((w, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rule bg-surface p-4">
                  <p className="font-semibold">{w.title || 'ผลงานไม่มีชื่อ'}</p>
                  <p className="text-ink-soft">{thaiDate(w.created_at)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  )
}
