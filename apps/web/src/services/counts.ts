import type { Database } from '../types/database'

/** The states of a certificate that is on the blockchain, or was. `issued_at` alone does not say so: the API also sets it for each new try. */
export const ISSUED: Database['public']['Enums']['cert_status'][] = ['verified', 'unclaimed', 'revoked']

/** The total of a query with `{ count: 'exact', head: true }`. No total is an error, not a zero. */
export async function total(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count, error } = await q
  if (error) throw error
  if (count === null) throw new Error('count missing')
  return count
}
