import type { ReactNode } from 'react'
import { NavIcon } from '../app/navIcons'
import { initialOf } from './ProfileCover'
import { Img } from './ui/Img'

export type HeroStat = { label: string; value: ReactNode; icon: { zone: string; path: string } }

const CHIP = 'max-w-full break-words rounded-full border border-field px-4 py-1'

/** D-068 profile header shared by /me/profile and /p/:slug, so the owner sees what visitors see:
 * a dark cover band, the round photo over its edge, name + status, short facts, skills, actions and three counts.
 * Status is shown once, under the name; the counts never repeat it. */
export function ProfileHero({ name, avatarUrl, status, facts, skills, moreSkills = 0, actions, stats, logo = false }: {
  name: string; avatarUrl?: string | null; status?: ReactNode; facts: string[]; skills: string[]; moreSkills?: number
  actions?: ReactNode; stats: HeroStat[]
  /** An institution logo: shown whole on paper instead of cropped to the circle. */
  logo?: boolean
}) {
  return (
    <header className="overflow-hidden rounded-lg bg-paper shadow-card">
      <div aria-hidden="true" className="relative h-14 bg-deep md:h-20">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(var(--mint) 1.2px, transparent 1.6px)', backgroundSize: '18px 18px' }} />
      </div>
      {/* Compact (audit 2026-12-18): photo sits beside the name at every width, and from lg the counts move to a right-hand
          column, so the tabs below start inside the first screen. */}
      <div className="flex flex-col gap-4 px-5 pb-5 md:px-8 lg:flex-row lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex items-start gap-4 md:gap-6">
            <div className="relative -mt-8 size-20 shrink-0 overflow-hidden rounded-full border-4 border-paper bg-brand md:-mt-10 md:size-28">
              {avatarUrl
                ? <Img src={avatarUrl} alt="" width={112} height={112} loading="eager" className={`size-full ${logo ? 'bg-paper object-contain p-2' : 'object-cover'}`} />
                : <span aria-hidden="true" className="grid size-full place-items-center font-display text-4xl md:text-5xl">{initialOf(name)}</span>}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2 pt-3 md:flex-row md:items-start md:justify-between md:gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <h1 className="text-[1.75rem] break-words md:text-[2.25rem]">{name}</h1>
                {status}
              </div>
              {actions && <div className="flex flex-wrap gap-2 md:shrink-0">{actions}</div>}
            </div>
          </div>
          {(facts.length > 0 || skills.length > 0) && (
            <div className="flex flex-col gap-2 md:pl-34">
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
          )}
        </div>
        {stats.length > 0 && <dl className="grid grid-cols-3 gap-3 border-t border-ink/15 pt-4 lg:w-64 lg:shrink-0 lg:grid-cols-1 lg:content-center lg:gap-2 lg:border-t-0 lg:border-l lg:pt-5 lg:pl-8">
          {stats.map((s) => (
            <div key={s.label} className="flex items-center gap-3 max-sm:items-end">
              {/* Phone: three numbers side by side without icons, so the header stays short. */}
              <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-surface sm:grid"><NavIcon zone={s.icon.zone} path={s.icon.path} className="size-5" /></span>
              <div className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-baseline lg:justify-between lg:gap-3">
                <dt className="text-muted">{s.label}</dt>
                <dd className="font-display text-xl tabular">{s.value}</dd>
              </div>
            </div>
          ))}
        </dl>}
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
