import { useEffect, useRef, useState } from 'react'
import { animate } from 'animejs'
import { prefersReducedMotion } from '../../lib/motion'

/** Number that counts up from 0 the first time it is seen (D-066). The final value is in the markup until then, and
 * always under reduced motion. Decorative: keep the real figure in screen-reader text where it matters. */
export function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(to)
  useEffect(() => {
    setShown(to)
    const el = ref.current
    if (!el || to <= 0 || prefersReducedMotion() || typeof IntersectionObserver !== 'function') return
    const o = { v: 0 }
    let run: { pause: () => void } | undefined
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return
      io.disconnect()
      run = animate(o, { v: to, duration: 900, ease: 'out(4)', onUpdate: () => setShown(Math.round(o.v)) })
    })
    io.observe(el)
    return () => { io.disconnect(); run?.pause() }
  }, [to])
  return <span ref={ref} className="tabular">{shown}</span>
}
