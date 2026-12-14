import type { ReactNode } from 'react'

export type Column<T> = {
  head: ReactNode
  cell: (row: T) => ReactNode
  /** Extra classes for this column's cells, e.g. 'whitespace-nowrap tabular' or 'text-right'. */
  className?: string
}

/**
 * The one table of the app (DESIGN_SYSTEM §5). Scrolls sideways inside its card on a phone instead of squeezing.
 * `compact` is for institution and staff pages (D-061): rows 20% shorter, no switch.
 * Empty and loading states stay with the page (EmptyState / SkeletonRows) so each can say what to do next.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, minWidth = '44rem', compact = false }: {
  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean
}) {
  const pad = compact ? 'px-4 py-3' : 'p-4'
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
