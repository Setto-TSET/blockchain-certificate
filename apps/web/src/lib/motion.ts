// DESIGN_SYSTEM.md §1 Motion — every scripted animation checks this first.
// matchMedia is missing in jsdom, so treat its absence as "reduce" (tests then skip animations).
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function hasFinePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches
}
