import { useRef, type KeyboardEvent } from 'react'

export type PillTab<K extends string> = { key: K; label: string; count?: number | null }

const PILL = 'relative isolate inline-flex min-h-11 items-center rounded-full border border-ink px-5 font-medium transition-colors duration-150 ease-out'

/** Shoppe-style capsule switch (D-064). WAI-ARIA tabs with automatic activation: arrows, Home and End move focus and
 * select; only the selected tab is in the Tab order. Controlled: the caller keeps the value (e.g. in the URL). */
export function PillTabs<K extends string>({ label, idPrefix, tabs, value, onChange }: {
  label: string; idPrefix: string; tabs: PillTab<K>[]; value: K; onChange: (key: K) => void
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const select = (i: number) => {
    const n = tabs.length
    const next = ((i % n) + n) % n
    onChange(tabs[next].key)
    refs.current[next]?.focus()
  }

  const onKey = (e: KeyboardEvent, i: number) => {
    const move = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (move === undefined) return
    e.preventDefault()
    select(move)
  }

  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-3">
      {tabs.map((t, i) => {
        const on = t.key === value
        return (
          <button key={t.key} ref={(el) => { refs.current[i] = el }} type="button" role="tab"
            id={`${idPrefix}-tab-${t.key}`} aria-controls={`${idPrefix}-panel-${t.key}`} aria-selected={on} tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)} onKeyDown={(e) => onKey(e, i)}
            className={`${PILL} ${on ? 'text-ink' : 'bg-paper text-ink hover:bg-surface'}`}>
            {/* The lime fill is its own element so a View Transition can glide it to the next tab (D-066). */}
            {on && <span data-pill aria-hidden="true" className="tab-pill absolute -inset-px -z-10 rounded-full bg-brand" style={{ viewTransitionName: `${idPrefix}-pill` }} />}
            {t.label}{t.count === null || t.count === undefined ? '' : ` (${t.count})`}
          </button>
        )
      })}
    </div>
  )
}
