import { useSearchParams } from 'react-router-dom'

/**
 * A filter value kept in the URL (`?key=value`) so a filtered list survives reload, back and a shared link (D-061).
 * The default is left out of the URL. Pass `allowed` for a fixed set of values: anything else typed into the URL reads as the default.
 */
export function useUrlState<T extends string>(key: string, fallback: T, allowed?: readonly T[]): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(key)
  const value = raw !== null && (!allowed || (allowed as readonly string[]).includes(raw)) ? (raw as T) : fallback
  // flushSync: the router would change the address in a transition, too late for a text box, which then loses letters.
  const set = (v: T) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (v === fallback || v === '') next.delete(key); else next.set(key, v)
    return next
  }, { replace: true, flushSync: true })
  return [value, set]
}

/**
 * The list item opened as a detail view, kept as `?id=` (D-075). Opening pushes a history entry, so the zone's
 * ย้อนกลับ and the browser's back return to the list; closing in code (after an action) replaces it.
 */
export function useOpenItem<T extends { id: string }>(list: T[] | undefined): [T | null, (item: T | null) => void] {
  const [params, setParams] = useSearchParams()
  const id = params.get('id')
  const open = (id && list?.find((i) => i.id === id)) || null
  const set = (item: T | null) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (item) next.set('id', item.id); else next.delete('id')
    return next
  }, { replace: !item })
  return [open, set]
}
