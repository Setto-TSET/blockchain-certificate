import { useLayoutEffect, useRef } from 'react'

// DESIGN_SYSTEM.md §1 Motion — every scripted animation checks this first.
// matchMedia is missing in jsdom, so treat its absence as "reduce" (tests then skip animations).
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** For a loading placeholder: what takes its place fades in instead of popping up (D-092). Lists with `stagger` and the next
 *  placeholder have their own way in. Only opacity, so it also suits people who asked for less motion. */
export function useHandOver<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    return () => {
      const box = el?.parentElement // still in the page here
      if (!box) return
      const before = new Set(box.children)
      // The new content is put in by the same commit, and the browser paints only after this.
      queueMicrotask(() => {
        for (const c of box.children) if (!before.has(c) && !c.matches('.skeleton, .stagger')) c.animate?.({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' })
      })
    }
  }, [])
  return ref
}
