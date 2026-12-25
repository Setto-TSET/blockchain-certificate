import { useSyncExternalStore } from 'react'

// matchMedia is missing in jsdom: tests see the wide layout unless they define it.
const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 64rem)') : null)
const subscribe = (changed: () => void) => {
  const q = query()
  q?.addEventListener('change', changed)
  return () => q?.removeEventListener('change', changed)
}

/** Tailwind's `lg` and up, for a page that behaves differently there and does not only look different. */
export const useWide = () => useSyncExternalStore(subscribe, () => query()?.matches ?? true)
