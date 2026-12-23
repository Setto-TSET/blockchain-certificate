import type { ReactNode } from 'react'

/** Number tile. `tone` picks the field: white card (default), brand for the headline figure, dark for contrast. */
const TONE = { grey: 'bg-paper text-ink', brand: 'bg-brand text-ink', dark: 'on-dark bg-deep text-on-dark' } as const

export function StatCard({ label, value, note, tone = 'grey' }: { label: string; value: number | string; note?: ReactNode; tone?: keyof typeof TONE }) {
  return (
    <div className={`flex flex-col gap-1 rounded-lg p-6 shadow-card ${TONE[tone]}`}>
      <p className="font-medium">{label}</p>
      <p className={`text-[2.5rem] leading-tight tabular ${typeof value === 'number' ? 'font-serif italic' : 'font-display'}`}>{typeof value === 'number' ? value.toLocaleString('th-TH') : value}</p>
      {note && <p className={tone === 'dark' ? 'text-on-dark/80' : tone === 'brand' ? 'text-ink' : 'text-ink-soft'}>{note}</p>}
    </div>
  )
}
