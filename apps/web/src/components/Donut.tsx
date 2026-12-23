import { useState } from 'react'

export type Slice = { label: string; value: number; tone: 'brand' | 'ink' | 'grey' | 'seal' }
const FILL: Record<Slice['tone'], string> = { brand: 'fill-brand', ink: 'fill-ink', grey: 'fill-surface-sunk', seal: 'fill-seal' }
const SWATCH: Record<Slice['tone'], string> = { brand: 'bg-brand', ink: 'bg-ink', grey: 'bg-surface-sunk', seal: 'bg-seal' }

function arc(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)} ${cy - r * Math.cos(a)}`
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${p(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)} Z`
}

/**
 * Parts of a whole (book fig 36). Brand tones fail the generic lightness/chroma band, so every slice keeps an ink outline,
 * a 2px paper gap, a labelled legend with values, and a screen-reader table — identity never rests on colour alone.
 */
export function Donut({ title, slices, center }: { title: string; slices: Slice[]; center?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const total = slices.reduce((a, s) => a + s.value, 0)
  let at = 0
  const shown = slices.filter((s) => s.value > 0)
  return (
    <figure className="flex flex-col gap-4">
      <figcaption className="font-display text-xl">{title}</figcaption>
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 200 200" className="size-44 shrink-0" aria-hidden="true">
          {total === 0
            ? <circle cx="100" cy="100" r="76" className="fill-none stroke-rule" strokeWidth="40" />
            : shown.map((s) => {
                const i = slices.indexOf(s)
                const a0 = (at / total) * 2 * Math.PI
                at += s.value
                const a1 = (at / total) * 2 * Math.PI
                const d = shown.length === 1 ? arc(100, 100, 56, 96, 0, 2 * Math.PI - 0.0001) : arc(100, 100, 56, hover === i ? 99 : 96, a0, a1)
                return (
                  <path key={s.label} d={d} className={`${FILL[s.tone]} stroke-ink transition-[d] duration-150`} strokeWidth="1"
                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                    <title>{`${s.label} ${s.value.toLocaleString('th-TH')}`}</title>
                  </path>
                )
              })}
          {shown.length > 1 && (() => {
            // 2px paper gaps between slices, drawn as radial strokes on top.
            let acc = 0
            return shown.map((s) => {
              const a = (acc / total) * 2 * Math.PI
              acc += s.value
              return <line key={`g-${s.label}`} x1={100 + 55 * Math.sin(a)} y1={100 - 55 * Math.cos(a)} x2={100 + 100 * Math.sin(a)} y2={100 - 100 * Math.cos(a)} className="stroke-paper" strokeWidth="2" />
            })
          })()}
          <text x="100" y="100" textAnchor="middle" dominantBaseline="central" className="fill-ink font-display text-[28px]">
            {hover !== null ? slices[hover]!.value.toLocaleString('th-TH') : (center ?? total.toLocaleString('th-TH'))}
          </text>
        </svg>
        <ul className="flex flex-col gap-2">
          {slices.map((s, i) => (
            <li key={s.label} className={`flex items-center gap-3 rounded-md px-2 py-1 ${hover === i ? 'bg-surface' : ''}`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <span aria-hidden="true" className={`size-4 rounded-sm border border-field ${SWATCH[s.tone]}`} />
              <span>{s.label}</span>
              <span className="ml-auto pl-4 font-medium tabular">{s.value.toLocaleString('th-TH')}</span>
              <span className="w-12 text-right text-ink-soft tabular">{total ? Math.round((s.value / total) * 100) : 0}%</span>
            </li>
          ))}
        </ul>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>กลุ่ม</th><th>จำนวน</th></tr></thead>
        <tbody>{slices.map((s) => <tr key={s.label}><td>{s.label}</td><td>{s.value}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}
