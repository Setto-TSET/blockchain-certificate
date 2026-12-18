import type { ReactNode } from 'react'
import { NavIcon } from '../app/navIcons'
import { initialOf } from './ProfileCover'
import { Img } from './ui/Img'

export type HeroStat = { label: string; value: ReactNode; icon: { zone: string; path: string } }

const CHIP = 'max-w-full break-words rounded-full border border-ink px-4 py-1'

/** D-068 profile header shared by /me/profile and /p/:slug, so the owner sees what visitors see:
 * a dark cover band, the round photo over its edge, name + status, short facts, skills, actions and three counts.
 * Status is shown once, under the name; the counts never repeat it. */
export function ProfileHero({ name, avatarUrl, status, facts, skills, moreSkills = 0, actions, stats }: {
  name: string; avatarUrl?: string | null; status?: ReactNode; facts: string[]; skills: string[]; moreSkills?: number
  actions?: ReactNode; stats: HeroStat[]
}) {
  return (
    <header className="overflow-hidden rounded-lg bg-paper shadow-card">
      <div aria-hidden="true" className="relative h-16 bg-ink md:h-36">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(var(--brand) 1.2px, transparent 1.6px)', backgroundSize: '18px 18px' }} />
      </div>
      <div className="flex flex-col gap-5 px-5 pb-5 md:gap-6 md:px-8 md:pb-6">
        <div className="flex flex-col gap-3 md:flex-row md:gap-6">
          <div className="relative -mt-10 size-20 shrink-0 overflow-hidden rounded-full border-4 border-paper bg-brand md:-mt-16 md:size-36">
            {avatarUrl
              ? <Img src={avatarUrl} alt="" width={144} height={144} loading="eager" className="size-full object-cover" />
              : <span aria-hidden="true" className="grid size-full place-items-center font-display text-4xl md:text-6xl">{initialOf(name)}</span>}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3 md:pt-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 flex-col gap-2">
                <h1 className="text-[1.75rem] break-words md:text-[2.5rem]">{name}</h1>
                {status}
              </div>
              {actions && <div className="flex flex-wrap gap-2 lg:shrink-0">{actions}</div>}
            </div>
            {facts.length > 0 && (
              <ul aria-label="ข้อมูลโดยย่อ" className="flex flex-wrap gap-2">
                {facts.map((a, i) => <li key={i} className={`${CHIP} bg-brand`}>{a}</li>)}
              </ul>
            )}
            {skills.length > 0 && (
              <ul aria-label="ทักษะ" className="flex flex-wrap gap-2">
                {skills.map((s, i) => <li key={i} className={`${CHIP} bg-paper`}>{s}</li>)}
                {moreSkills > 0 && <li className={`${CHIP} bg-surface`}>+{moreSkills}</li>}
              </ul>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-3 border-t border-ink/15 pt-4 md:gap-4 md:pt-5">
          {stats.map((s) => (
            <div key={s.label} className="flex items-center gap-3">
              {/* Phone: three numbers side by side without icons, so the header stays short (audit 2026-12-18). */}
              <span className="hidden size-11 shrink-0 place-items-center rounded-full bg-surface sm:grid"><NavIcon zone={s.icon.zone} path={s.icon.path} className="size-6" /></span>
              <div className="flex min-w-0 flex-col">
                <dt className="text-muted">{s.label}</dt>
                <dd className="font-display text-xl tabular">{s.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </header>
  )
}

/** Icons for the stats row, taken from the menu set (NavIcon) so no new glyphs are drawn. */
export const STAT_ICON = {
  certs: { zone: 'me', path: 'documents' },
  files: { zone: 'admin', path: 'files' },
  skills: { zone: 'institution', path: 'jobs' },
} as const
