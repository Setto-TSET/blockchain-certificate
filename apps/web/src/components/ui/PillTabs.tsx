import { useRef, type KeyboardEvent } from 'react'

export type PillTab<K extends string> = { key: K; label: string; count?: number | null }

const PILL = 'relative isolate inline-flex min-h-11 items-center rounded-full border border-field px-5 font-medium transition-colors duration-150 ease-out'

/** Shoppe-style capsule switch (D-064). WAI-ARIA tabs with automatic activation: arrows, Home and End move focus and
 * select; only the selected tab is in the Tab order. Controlled: the caller keeps the value (e.g. in the URL). */
export function PillTabs<K extends string>({ label, idPrefix, tabs, value, onChange, side = false }: {
  label: string; idPrefix: string; tabs: PillTab<K>[]; value: K; onChange: (key: K) => void
  /** D-068: a column beside the panel from lg up (a wrapping row below), so Up/Down move too. */
  side?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const select = (i: number) => {
    const n = tabs.length
    const next = ((i % n) + n) % n
    onChange(tabs[next].key)
    refs.current[next]?.focus()
  }

  const onKey = (e: KeyboardEvent, i: number) => {
    const move = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: side ? i + 1 : undefined, ArrowUp: side ? i - 1 : undefined, Home: 0, End: tabs.length - 1 }[e.key]
    if (move === undefined) return
    e.preventDefault()
    select(move)
  }

  return (
    <div role="tablist" aria-label={label} aria-orientation={side ? 'vertical' : undefined} className={`flex flex-wrap gap-3 ${side ? 'lg:flex-col lg:flex-nowrap' : ''}`}>
      {tabs.map((t, i) => {
        const on = t.key === value
        return (
          <button key={t.key} ref={(el) => { refs.current[i] = el }} type="button" role="tab"
            id={`${idPrefix}-tab-${t.key}`} aria-controls={`${idPrefix}-panel-${t.key}`} aria-selected={on} tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)} onKeyDown={(e) => onKey(e, i)}
            className={`${PILL} ${side ? 'lg:justify-start' : ''} ${on ? 'text-on-primary' : 'bg-paper text-ink hover:bg-surface'}`}>
            {/* The fill is its own element so a View Transition can glide it to the next tab (D-066). */}
            {on && <span data-pill aria-hidden="true" className="tab-pill absolute inset-0 -z-10 rounded-full bg-primary" style={{ viewTransitionName: `${idPrefix}-pill` }} />}
            {t.label}{t.count === null || t.count === undefined ? '' : ` (${t.count})`}
          </button>
        )
      })}
    </div>
  )
}
