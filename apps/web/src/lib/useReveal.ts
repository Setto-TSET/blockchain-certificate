import { useLayoutEffect, useRef } from 'react'
import { animate, onScroll } from 'animejs'
import type { FunctionValue } from 'animejs'
import { prefersReducedMotion } from './motion'

/** Scroll reveal (D-066): the element's children rise into place the first time it scrolls into view, in a capped
 * stagger (6 steps). Runs in a layout effect, so nothing is hidden without JS; does nothing under reduced motion. */
export function useReveal<T extends HTMLElement>(ready = true) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!ready || !el || prefersReducedMotion()) return
    const a = animate(el.children, {
      opacity: [0, 1],
      y: [20, 0],
      duration: 600,
      delay: ((_t, i) => Math.min(i ?? 0, 6) * 60) as FunctionValue,
      ease: 'out(4)',
      autoplay: onScroll({ target: el, enter: 'bottom-=10% top', repeat: false }),
    })
    return () => { a.revert() }
  }, [ready])
  return ref
}
