import type { ReactNode } from 'react'

/** Positivus number tile. `tone` picks the field: grey (default), lime for the headline figure, dark for contrast. */
const TONE = { grey: 'bg-surface text-ink', brand: 'bg-brand text-ink', dark: 'on-dark bg-ink text-on-dark' } as const

export function StatCard({ label, value, note, tone = 'grey' }: { label: string; value: number | string; note?: ReactNode; tone?: keyof typeof TONE }) {
  return (
    <div className={`flex flex-col gap-1 rounded-lg p-6 shadow-card ${TONE[tone]}`}>
      <p className="font-medium">{label}</p>
      <p className="font-display text-[2.5rem] leading-tight tabular">{typeof value === 'number' ? value.toLocaleString('th-TH') : value}</p>
      {note && <p className={`text-sm ${tone === 'dark' ? 'text-on-dark/80' : 'text-ink-soft'}`}>{note}</p>}
    </div>
  )
}
