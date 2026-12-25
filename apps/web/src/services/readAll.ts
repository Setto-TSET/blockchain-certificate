/** PostgREST returns at most 1,000 rows a call (supabase/config.toml max_rows). */
const READ_ROWS = 1000

/**
 * Every row of a list, read in rounds. `page` needs `{ count: 'exact' }` and an order that never ties, oldest first: a row added
 * meanwhile then lands at the end and shifts no round. A row deleted between two rounds can still shift the next one, so that one row is
 * missed until the list is read again. Throws rather than return part of the list.
 */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + READ_ROWS - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (count !== null && rows.length >= count) return rows
    if (count === null || !data?.length) throw new Error('list incomplete')
  }
}
