import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/**
 * A filter value kept in the URL (`?key=value`) so a filtered list survives reload, back and a shared link (D-061).
 * The default is left out of the URL. Pass `allowed` for a fixed set of values: anything else typed into the URL reads as the default.
 * `resets`: another key that a change takes out with it, such as the page number of a list that is now a different one.
 */
export function useUrlState<T extends string>(key: string, fallback: T, allowed?: readonly T[], resets?: string): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(key)
  const value = raw !== null && (!allowed || (allowed as readonly string[]).includes(raw)) ? (raw as T) : fallback
  // flushSync: the router would change the address in a transition, too late for a text box, which then loses letters.
  const set = (v: T) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (v === fallback || v === '') next.delete(key); else next.set(key, v)
    if (resets) next.delete(resets)
    return next
  }, { replace: true, flushSync: true })
  return [value, set]
}

/** `value` once it has not changed for a moment: a search that asks the server waits for the end of the word. */
export function useSettled<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

/**
 * The item whose panel is open, kept as `?id=`. Opening adds a history entry, so Back closes the panel; closing goes back over that entry,
 * and a panel that came with the address is closed in place.
 */
export function useOpenId() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const id = params.get('id')
  const fromList = Boolean((location.state as { panel?: boolean } | null)?.panel)
  // What is open now, for a caller that kept an older `close`, such as an answer that took a while.
  const now = useRef({ id, fromList })
  // The router needs a moment. Until the address has changed, a second press opens nothing more and does not go back twice.
  const opening = useRef<string | null>(null)
  const leaving = useRef(false)
  useLayoutEffect(() => { now.current = { id, fromList } }, [id, fromList])
  useLayoutEffect(() => { opening.current = null; leaving.current = false }, [location.key])
  const put = (next: string | null) => (p: URLSearchParams) => {
    const n = new URLSearchParams(p)
    if (next) n.set('id', next); else n.delete('id')
    return n
  }
  const close = () => {
    if (!now.current.id || leaving.current) return false
    leaving.current = true
    if (now.current.fromList) navigate(-1)
    else setParams(put(null), { replace: true })
    return true
  }
  return {
    id,
    open: (next: string) => {
      if (next === now.current.id || next === opening.current) return
      opening.current = next
      setParams(put(next), { state: { panel: true } })
    },
    close: () => { close() },
    /** Closes the panel only if it still shows this one. Says whether it did. */
    closeIf: (which: string) => now.current.id === which && close(),
  }
}
