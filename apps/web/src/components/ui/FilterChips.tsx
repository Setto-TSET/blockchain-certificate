/** One choice among a few filters, each with how many rows it shows. `count` null: not known, so nothing is said about it. */
export function FilterChips<T extends string>({ label, value, chips, onChange, disabled = false }: {
  label: string; value: T; chips: { id: T; label: string; count: number | string | null }[]; onChange: (id: T) => void; disabled?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {chips.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} disabled={disabled} onClick={() => onChange(c.id)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-field bg-paper px-4 font-medium transition-colors duration-150 enabled:hover:bg-surface disabled:cursor-not-allowed aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:enabled:hover:bg-primary-hover">
          {c.label}
          {c.count !== null && <CountMark>{typeof c.count === 'number' ? c.count.toLocaleString('th-TH') : c.count}</CountMark>}
        </button>
      ))}
    </div>
  )
}

/** A number on mint, readable on every ground of both themes. */
export const CountMark = ({ children }: { children: string }) => <span className="rounded-sm border border-deep bg-mint px-2 leading-relaxed text-deep tabular">{children}</span>
