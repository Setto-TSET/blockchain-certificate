import type { PointerEvent } from 'react'
import { prefersReducedMotion } from './motion'

export const TILT_MAX = 6 // degrees

const VARS = ['--rx', '--ry', '--mx', '--my'] as const

/** Pointer tilt (D-066): spread onto a card with class `tilt`. Mouse only (touch scrolls), never under reduced motion. */
export const tilt = {
  onPointerMove(e: PointerEvent<HTMLElement>) {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    el.style.setProperty('--rx', `${((0.5 - y) * TILT_MAX).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${((x - 0.5) * TILT_MAX).toFixed(2)}deg`)
    el.style.setProperty('--mx', `${Math.round(x * 100)}%`)
    el.style.setProperty('--my', `${Math.round(y * 100)}%`)
  },
  onPointerLeave(e: PointerEvent<HTMLElement>) {
    for (const v of VARS) e.currentTarget.style.removeProperty(v)
  },
}
