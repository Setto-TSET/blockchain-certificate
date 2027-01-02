import type { ReactNode } from 'react'
import { CountUp } from './CountUp'

/** Number tile: always a white card, so no number looks more important than it is. `alert`: a failure someone has to act on (D-095).
 * The figure is in the display serif; its `unit` follows in plain small letters, and marks a string (`0.0412`, `+1.5`) as a figure too. */
export function StatCard({ label, value, unit, note, alert = false }: { label: ReactNode; value: number | string; unit?: string; note?: ReactNode; alert?: boolean }) {
  const figure = typeof value === 'number' || unit !== undefined
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-paper p-4 text-ink shadow-card sm:p-6">
      <p className="font-medium">{label}</p>
      <p className={`text-[2.5rem] leading-tight tabular ${figure ? 'font-serif italic' : 'font-display'} ${alert ? 'text-void' : ''}`}>
        {typeof value === 'number' ? <CountUp value={value} /> : value}{unit && <> <span className="font-sans text-xl not-italic">{unit}</span></>}
      </p>
      {note && <p className="text-ink-soft">{note}</p>}
    </div>
  )
}
