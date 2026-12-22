import type { CSSProperties, ReactNode } from 'react'

export type Column<T> = {
  head: ReactNode
  cell: (row: T) => ReactNode
  /** Extra classes for this column's cells, e.g. 'whitespace-nowrap tabular' or 'text-right'. */
  className?: string
}

/**
 * The one table of the app (DESIGN_SYSTEM §5). Scrolls sideways inside its card on a phone instead of squeezing.
 * `compact` is for institution and staff pages (D-061): rows 20% shorter, no switch.
 * `stack` turns each row into a card of "head: value" lines below md, so nothing is cut off on a phone (string heads only).
 * Empty and loading states stay with the page (EmptyState / SkeletonRows) so each can say what to do next.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, minWidth = '44rem', compact = false, stack = false }: {
  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean; stack?: boolean
}) {
  const pad = compact ? 'px-4 py-3' : 'p-4'
  if (stack) {
    // Explicit roles: display: block/grid would otherwise drop the table semantics for screen readers.
    return (
      <div className="relative overflow-x-auto rounded-lg bg-paper shadow-card">
        <table role="table" className="w-full text-left max-md:block md:min-w-(--table-min)" style={{ '--table-min': minWidth } as CSSProperties}>
          <caption className="sr-only">{caption}</caption>
          <thead role="rowgroup" className="bg-surface max-md:sr-only">
            <tr role="row">{columns.map((c, j) => <th key={j} role="columnheader" scope="col" className={`${pad} font-medium ${c.className ?? ''}`}>{c.head}</th>)}</tr>
          </thead>
          <tbody role="rowgroup" className="max-md:block">
            {rows.map((r, i) => (
              <tr key={rowKey(r, i)} role="row" className="border-t border-ink max-md:block max-md:px-4 max-md:py-3 max-md:first:border-t-0">
                {columns.map((c, j) => (
                  <td key={j} role="cell" data-label={typeof c.head === 'string' ? c.head : undefined}
                    className={`${compact ? 'md:px-4 md:py-3' : 'md:p-4'} align-top max-md:grid max-md:grid-cols-[7rem_minmax(0,1fr)] max-md:gap-3 max-md:py-1 max-md:before:text-ink-soft max-md:before:content-[attr(data-label)] ${c.className ?? ''}`}>
                    <div className="wrap-anywhere">{c.cell(r)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="relative overflow-x-auto rounded-lg bg-paper shadow-card">
      <table className="w-full text-left" style={{ minWidth }}>
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface">
          <tr>{columns.map((c, j) => <th key={j} scope="col" className={`${pad} font-medium ${c.className ?? ''}`}>{c.head}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} className="border-t border-ink">
              {columns.map((c, j) => <td key={j} className={`${pad} align-top ${c.className ?? ''}`}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
