import type { ReactNode } from 'react'
import { CountUp } from './CountUp'

/** Number tile. `tone` picks the field: white card (default), brand for the headline figure, dark for contrast. */
const TONE = { grey: 'bg-paper text-ink', brand: 'bg-brand text-ink', dark: 'on-dark bg-deep text-on-dark' } as const

/** The figure is in the display serif; its `unit` follows in plain small letters, and marks a string (`0.0412`, `+1.5`) as a figure too. */
export function StatCard({ label, value, unit, note, tone = 'grey' }: { label: ReactNode; value: number | string; unit?: string; note?: ReactNode; tone?: keyof typeof TONE }) {
  const figure = typeof value === 'number' || unit !== undefined
  return (
    <div className={`flex flex-col gap-1 rounded-lg p-4 shadow-card sm:p-6 ${TONE[tone]}`}>
      <p className="font-medium">{label}</p>
      <p className={`text-[2.5rem] leading-tight tabular ${figure ? 'font-serif italic' : 'font-display'}`}>
        {typeof value === 'number' ? <CountUp value={value} /> : value}{unit && <> <span className="font-sans text-xl not-italic">{unit}</span></>}
      </p>
      {note && <p className={tone === 'dark' ? 'text-on-dark/80' : tone === 'brand' ? 'text-ink' : 'text-ink-soft'}>{note}</p>}
    </div>
  )
}
