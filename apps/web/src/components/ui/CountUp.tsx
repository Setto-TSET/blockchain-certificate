import { useLayoutEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/motion'

const MS = 400
const text = (n: number) => n.toLocaleString('th-TH')

/** A count that runs up to its value, and on from there when a newer one arrives (D-092). React always holds the final number; only the drawing lags. */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current
    const from = shown.current
    if (!el || from === value || prefersReducedMotion()) { shown.current = value; return }
    const began = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const left = 1 - Math.min(1, (now - began) / MS)
      shown.current = left === 0 ? value : Math.round(value - (value - from) * left ** 3)
      el.textContent = text(shown.current)
      if (left > 0) frame = requestAnimationFrame(draw)
    }
    draw(began)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span ref={ref}>{text(value)}</span>
}
