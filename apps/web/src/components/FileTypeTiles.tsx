import type { ReactNode } from 'react'
import { KeepWords } from './ui/KeepWords'

export type Tile<T extends string> = { id: T; label: string; count: number; icon: ReactNode; tone: 'brand' | 'ink' | 'grey' | 'paper'; note?: string }
const TONE = {
  brand: 'bg-brand text-ink',
  ink: 'bg-deep text-on-dark',
  grey: 'bg-surface text-ink',
  paper: 'bg-paper text-ink',
} as const

/** File-manager category tiles (big icon, label, count) that double as the type filter. */
export function FileTypeTiles<T extends string>({ label, tiles, value, onChange }: { label: string; tiles: Tile<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="stagger grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {tiles.map((t) => (
        <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => onChange(t.id)}
          className={`flex flex-col items-start gap-3 rounded-lg border border-field p-4 text-left transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 aria-pressed:shadow-card ${TONE[t.tone]}`}>
          <span className="grid size-12 place-items-center rounded-full border border-current bg-paper/20" aria-hidden="true">{t.icon}</span>
          <span className="flex w-full items-baseline justify-between gap-2">
            <span className="font-medium leading-snug"><KeepWords>{t.label}</KeepWords></span>
            <span className="font-display text-2xl tabular">{t.count.toLocaleString('th-TH')}</span>
          </span>
          {t.note && <span className="opacity-80"><KeepWords>{t.note}</KeepWords></span>}
        </button>
      ))}
    </div>
  )
}

const svg = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
)
export const ICON = {
  all: svg(<><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></>),
  pdf: svg(<><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /><path d="M8.5 13h7M8.5 16.5h5" /></>),
  image: svg(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8.5" /></>),
  other: svg(<><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /></>),
  cert: svg(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M7 8h10M7 11h6" /><circle cx="16" cy="17" r="2.5" /><path d="M14.5 19l-.5 2.5 2-1 2 1-.5-2.5" /></>),
  upload: svg(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></>),
  revoked: svg(<><circle cx="12" cy="12" r="8.5" /><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" /></>),
  trash: svg(<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" /></>),
}
