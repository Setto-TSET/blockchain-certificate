import { DEMO } from './demo'

/** How long a loaded list is shown again without asking the server when the visitor comes back to a page. */
const FRESH_MS = 30_000
let changedAt = 0

/** Call after anything is saved, and when the signed-in person changes: data loaded before now is out of date everywhere,
 * not only under the query keys the page remembers to invalidate (e.g. issuing also changes the institution overview). */
export function markDataChanged(): void {
  changedAt = Date.now()
}

/** Default staleTime (main.tsx). A query with its own staleTime is not affected. Demo data changes without any request. */
export function defaultStaleTime(query: { state: { dataUpdatedAt: number } }): number {
  return DEMO || query.state.dataUpdatedAt <= changedAt ? 0 : FRESH_MS
}
