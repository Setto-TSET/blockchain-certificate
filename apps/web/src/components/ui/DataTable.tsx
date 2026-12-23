import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from './Button'

export type Column<T> = {
  head: ReactNode
  cell: (row: T) => ReactNode
  /** Extra classes for this column's cells, e.g. 'whitespace-nowrap tabular' or 'text-right'. */
  className?: string
  /** Makes the heading a sort button (string heads only). Sorts the rows given, so use it only when the page holds the whole list, not one page of it. */
  sort?: (row: T) => string | number | null | undefined
}
/** Row checkboxes with one for every row shown. The page keeps the keys (`rowKey`), so a selection survives filtering. */
export type Selection<T> = { picked: ReadonlySet<string>; onChange: (next: Set<string>) => void; label: (row: T) => string; disabled?: (row: T) => boolean; max?: number }
type Sort = { col: number; desc: boolean } | null

export function sortRows<T>(rows: T[], by: Column<T>['sort'], desc: boolean): T[] {
  if (!by) return rows
  return [...rows].sort((a, b) => {
    const x = by(a), y = by(b)
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1 // empty values stay last both ways
    const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th')
    return desc ? -n : n
  })
}

/**
 * The one table of the app (DESIGN_SYSTEM §5). Scrolls sideways inside its card on a phone instead of squeezing.
 * `compact` is for institution and staff pages (D-061): rows 20% shorter, no switch.
 * `stack` turns each row into a card of "head: value" lines below md, so nothing is cut off on a phone (string heads only).
 * Empty and loading states stay with the page (EmptyState / SkeletonRows) so each can say what to do next.
 */
export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey, minWidth = '44rem', compact = false, stack = false, select, pageSize }: {
  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean; stack?: boolean; select?: Selection<T>
  /** Shows this many rows at a time. The page must hold the whole list. */
  pageSize?: number
}) {
  const [sort, setSort] = useState<Sort>(null)
  const [page, setPage] = useState(0)
  const sorted = sort ? sortRows(unsorted, given[sort.col]?.sort, sort.desc) : unsorted
  const pages = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1
  const at = Math.min(page, pages - 1) // rows can disappear under an open page (search, revoke)
  const rows = pageSize ? sorted.slice(at * pageSize, (at + 1) * pageSize) : sorted
  const capId = useId()
  const full = select?.max !== undefined && select.picked.size >= select.max
  // The reason for screen readers; the page shows its own "ครั้งละไม่เกิน" line.
  const capNote = full && <p id={capId} className="sr-only">เลือกครบ {select?.max} รายการแล้ว เอาเครื่องหมายออกก่อนจึงเลือกรายการอื่นได้</p>
  const columns = select ? [selectColumn(select, rows, rowKey, full, capId), ...given] : given
  const heads = columns.map((c) => {
    const col = given.indexOf(c)
    if (!c.sort) return { head: c.head }
    const dir: 'ascending' | 'descending' | 'none' = sort?.col !== col ? 'none' : sort.desc ? 'descending' : 'ascending'
    return {
      dir,
      head: (
        // First press sorts up, the second down, the third returns to the page's own order.
        <button type="button" onClick={() => { setPage(0); setSort(dir === 'none' ? { col, desc: false } : dir === 'ascending' ? { col, desc: true } : null) }}
          className="-my-2 inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap hover:underline">
          {c.head}
          <svg aria-hidden="true" width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 7l4-4 4 4" className={dir === 'ascending' ? '' : 'opacity-35'} /><path d="M3 11l4 4 4-4" className={dir === 'descending' ? '' : 'opacity-35'} />
          </svg>
        </button>
      ),
    }
  })
  const pad = compact ? 'px-4 py-3' : 'p-4'
  const mark = (r: T, i: number) => (select?.picked.has(rowKey(r, i)) ? { 'data-picked': '' } : {})
  const pager = pages > 1 && (
    <nav aria-label={`เลื่อนหน้า ${caption}`} className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" aria-disabled={at === 0} onClick={() => setPage(Math.max(0, at - 1))}>ก่อนหน้า</Button>
      <span aria-live="polite" className="tabular">หน้า {at + 1} / {pages}</span>
      <Button variant="secondary" aria-disabled={at + 1 >= pages} onClick={() => setPage(Math.min(pages - 1, at + 1))}>ถัดไป</Button>
    </nav>
  )
  if (stack) {
    // Explicit roles: display: block/grid would otherwise drop the table semantics for screen readers.
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <div className="relative overflow-x-auto rounded-lg bg-paper shadow-card">
          <table role="table" className="w-full text-left max-md:block md:min-w-(--table-min)" style={{ '--table-min': minWidth } as CSSProperties}>
            <caption className="sr-only">{caption}</caption>
            <thead role="rowgroup" className="bg-surface max-md:sr-only">
              <tr role="row">{columns.map((c, j) => <th key={j} role="columnheader" scope="col" aria-sort={heads[j].dir} className={`${pad} font-medium ${c.className ?? ''}`}>{heads[j].head}</th>)}</tr>
            </thead>
            <tbody role="rowgroup" className="max-md:block">
              {rows.map((r, i) => (
                <tr key={rowKey(r, i)} role="row" {...mark(r, i)} className="border-t border-rule data-picked:bg-picked max-md:block max-md:px-4 max-md:py-3 max-md:first:border-t-0">
                  {columns.map((c, j) => (
                    <td key={j} role="cell" data-label={typeof c.head === 'string' ? c.head : undefined}
                      className={`${compact ? 'md:px-4 md:py-3' : 'md:p-4'} align-top max-md:grid max-md:grid-cols-[6rem_minmax(0,1fr)] max-md:gap-3 max-md:py-1 max-md:before:text-ink-soft max-md:before:content-[attr(data-label)] ${c.className ?? ''}`}>
                      <div className="wrap-anywhere">{c.cell(r)}</div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {capNote}
        {pager}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="relative overflow-x-auto rounded-lg bg-paper shadow-card">
        <table className="w-full text-left" style={{ minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface">
            <tr>{columns.map((c, j) => <th key={j} scope="col" aria-sort={heads[j].dir} className={`${pad} font-medium ${c.className ?? ''}`}>{heads[j].head}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={rowKey(r, i)} {...mark(r, i)} className="border-t border-rule data-picked:bg-picked">
                {columns.map((c, j) => <td key={j} className={`${pad} align-top ${c.className ?? ''}`}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {capNote}
      {pager}
    </div>
  )
}

function selectColumn<T>({ picked, onChange, label, disabled }: Selection<T>, rows: T[], rowKey: (row: T, i: number) => string, full: boolean, capId: string): Column<T> {
  const keys = rows.flatMap((r, i) => (disabled?.(r) ? [] : [rowKey(r, i)]))
  const on = keys.filter((k) => picked.has(k)).length
  const all = keys.length > 0 && on === keys.length
  const flip = (some: string[], add: boolean) => {
    const next = new Set(picked)
    for (const k of some) if (add) next.add(k); else next.delete(k)
    onChange(next)
  }
  const box = (props: { checked: boolean; mixed?: boolean; off: boolean; why?: string; name: string; flip: (add: boolean) => void }) => (
    // The label fills a 44px target around the 20px box.
    <label className="-my-2 -ml-3 grid size-11 cursor-pointer place-items-center has-disabled:cursor-not-allowed">
      <input type="checkbox" className="size-5 accent-ink" aria-label={props.name} aria-describedby={props.why} checked={props.checked} disabled={props.off}
        ref={(el) => { if (el) el.indeterminate = Boolean(props.mixed) }} onChange={(e) => props.flip(e.target.checked)} />
    </label>
  )
  return {
    className: 'w-14',
    // At the cap the header box only clears, everything picked, also what is not shown.
    head: box({ checked: all, mixed: on > 0 && !all, off: !full && keys.length === 0, name: full ? 'ล้างที่เลือกทั้งหมด' : 'เลือกทั้งหมดที่แสดง',
      flip: (add) => (full ? onChange(new Set()) : flip(keys, add)) }),
    // rowKey may use the index, so read it from the same list the keys came from.
    cell: (r) => {
      const k = rowKey(r, rows.indexOf(r))
      const never = Boolean(disabled?.(r))
      const capped = full && !never && !picked.has(k)
      return box({ checked: picked.has(k), off: never || capped, why: capped ? capId : undefined, name: `เลือก ${label(r)}`, flip: (add) => flip([k], add) })
    },
  }
}
