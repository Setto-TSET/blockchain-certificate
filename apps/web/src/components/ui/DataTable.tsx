import { useId, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Button } from './Button'

export type Column<T> = {
  head: ReactNode
  cell: (row: T) => ReactNode
  /** Extra classes for this column's cells, e.g. 'whitespace-nowrap tabular' or 'text-right'. */
  className?: string
  /** Makes the heading a sort button (string heads only). Sorts the rows given, so use it only when the page holds the whole list, not one page of it. */
  sort?: (row: T) => string | number | null | undefined
  /** The headline of a `brief` row on a phone; the first column unless one says so. */
  lead?: boolean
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
 * `stack="brief"`: there a row is its headline with the other cells in a line below, without their heads. `stack="mark"`: the same for a
 * headline that starts with a 44px picture; the line below then starts under the words.
 * `opens`: a press anywhere on a row is a press on the first button in it. That button is what a keyboard reaches, so it must exist.
 * Empty and loading states stay with the page (EmptyState / SkeletonRows) so each can say what to do next.
 */
export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey, minWidth = '44rem', compact = false, stack = false, select, pageSize, unit, opens = false }: {
  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean; stack?: boolean | 'brief' | 'mark'; select?: Selection<T>
  /** Shows this many rows at a time. The page must hold the whole list. */
  pageSize?: number
  /** What a row is ("คน", "ไฟล์"): the total is then shown too. */
  unit?: string
  opens?: boolean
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
  const mark = (r: T, i: number) => ({ ...(select?.picked.has(rowKey(r, i)) ? { 'data-picked': '' } : {}), ...(opens ? { onClick: pressRow } : {}) })
  const opening = opens ? 'cursor-pointer transition-colors duration-150 hover:bg-surface' : ''
  const pager = <Pager caption={caption} at={at} pages={pages} total={unsorted.length} unit={unit} onPage={setPage} />
  if (stack) {
    const brief = stack !== true
    const marked = columns.findIndex((c) => c.lead)
    const lead = marked >= 0 ? marked : select ? 1 : 0 // never the checkboxes
    const cellLook = (j: number) => (!brief ? 'max-md:grid max-md:grid-cols-[6rem_minmax(0,1fr)] max-md:gap-3 max-md:py-1 max-md:before:text-ink-soft max-md:before:content-[attr(data-label)]'
      : j !== lead ? 'max-md:text-ink-soft'
        : stack === 'mark' ? 'max-md:order-first max-md:-ml-14 max-md:basis-[calc(100%+3.5rem)]' : 'max-md:order-first max-md:basis-full')
    const rowLook = !brief ? 'max-md:block max-md:px-4' : `max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:pr-4 ${stack === 'mark' ? 'max-md:pl-[4.5rem]' : 'max-md:pl-4'}`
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
                <tr key={rowKey(r, i)} role="row" {...mark(r, i)} className={`border-t border-rule data-picked:bg-picked max-md:py-3 max-md:first:border-t-0 ${rowLook} ${opening}`}>
                  {columns.map((c, j) => {
                    const value = c.cell(r)
                    return (
                      <td key={j} role="cell" data-label={typeof c.head === 'string' ? c.head : undefined}
                        className={`${compact ? 'md:px-4 md:py-3' : 'md:p-4'} align-top ${cellLook(j)} ${brief && value === '—' ? 'max-md:sr-only' : ''} ${c.className ?? ''}`}>
                        <div className="wrap-anywhere">{value}</div>
                      </td>
                    )
                  })}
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
              <tr key={rowKey(r, i)} {...mark(r, i)} className={`border-t border-rule data-picked:bg-picked ${opening}`}>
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

/** A press on a row that is not on one of its own controls, and is not the end of selecting text. */
function pressRow(e: MouseEvent<HTMLTableRowElement>) {
  if ((e.target as Element).closest('a, button, input, label') || window.getSelection()?.toString()) return
  const button = e.currentTarget.querySelector('button')
  button?.focus() // a panel that closes gives the focus back to it
  button?.click()
}

/** Where a paged table is, and how much there is. A page that reads its rows from the database one page at a time puts it under the table itself. */
export function Pager({ caption, at, pages, total, unit, onPage }: { caption: string; at: number; pages: number; total: number; unit?: string; onPage: (at: number) => void }) {
  if (pages <= 1 && !unit) return null
  const text = [pages > 1 && `หน้า ${(at + 1).toLocaleString('th-TH')} จาก ${pages.toLocaleString('th-TH')}`, unit && `${total.toLocaleString('th-TH')} ${unit}`].filter(Boolean).join(' · ')
  return (
    <nav aria-label={`เลื่อนหน้า ${caption}`} className="flex min-h-12 flex-wrap items-center justify-between gap-3">
      <p aria-live="polite" className="tabular">{text}</p>
      {pages > 1 && (
        <div className="flex gap-2">
          <Button variant="secondary" aria-disabled={at === 0} onClick={() => onPage(Math.max(0, at - 1))}>ก่อนหน้า</Button>
          <Button variant="secondary" aria-disabled={at + 1 >= pages} onClick={() => onPage(Math.min(pages - 1, at + 1))}>ถัดไป</Button>
        </div>
      )}
    </nav>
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
