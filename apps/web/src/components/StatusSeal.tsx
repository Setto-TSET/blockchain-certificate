import { useLayoutEffect, useRef } from 'react'
import { animate, createTimeline, svg } from 'animejs'
import { SEAL_STATUS, type SealStatus } from '../lib/labels'
import { prefersReducedMotion } from '../lib/motion'

const TONE: Record<SealStatus, string> = {
  verified: 'text-seal',
  revoked: 'text-void',
  expired: 'text-amber',
  unverified: 'text-muted',
}

// DESIGN_SYSTEM.md §1: status is told by shape + symbol + colour, never colour alone.
function Marks({ status }: { status: SealStatus }) {
  const ink = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (status) {
    case 'verified':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" {...ink} />
          <circle cx="60" cy="60" r="46" strokeWidth="1.5" {...ink} />
          <path data-draw d="M40 61 L53 74 L80 46" strokeWidth="6" {...ink} />
        </>
      )
    case 'revoked':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" {...ink} />
          <circle cx="60" cy="60" r="46" strokeWidth="1.5" {...ink} />
          <path data-draw d="M46 46 L74 74 M74 46 L46 74" strokeWidth="6" {...ink} />
          <path data-draw d="M20 100 L100 20" strokeWidth="3" {...ink} />
        </>
      )
    case 'expired':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" strokeDasharray="7 6" {...ink} />
          <circle data-draw cx="60" cy="60" r="20" strokeWidth="4" {...ink} />
          <path data-draw d="M60 49 V60 L68 66" strokeWidth="4" {...ink} />
        </>
      )
    case 'unverified':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="1.5" {...ink} />
          <path data-draw d="M50 50 A10 10 0 1 1 64 59 C61 61 60 63 60 67" strokeWidth="5" {...ink} />
          <circle cx="60" cy="79" r="3" fill="currentColor" />
        </>
      )
  }
}

/** Status seal (DESIGN_SYSTEM.md §5). Stamps once on mount; remount it (change `key`) to stamp again. */
export function StatusSeal({ status, size = 120, stamp = true }: { status: SealStatus; size?: number; stamp?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !stamp) return
    if (prefersReducedMotion()) {
      const fade = animate(el, { opacity: [0, 1], duration: 200, ease: 'linear' })
      return () => { fade.revert() }
    }
    // The one signature beat: press down (scale 1.15→1, −3°→0, 260ms), then the symbol inks in.
    const tl = createTimeline()
      .add(el, { scale: [1.15, 1], rotate: [-3, 0], opacity: [0, 1], duration: 260, ease: 'out(3)' })
      .add(svg.createDrawable(el.querySelectorAll('[data-draw]')), { draw: ['0 0', '0 1'], duration: 320, ease: 'out(2)' }, '-=80')
    return () => { tl.revert() }
  }, [stamp])

  return (
    <svg ref={ref} viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={SEAL_STATUS[status].label} className={`shrink-0 ${TONE[status]}`}>
      <Marks status={status} />
    </svg>
  )
}
