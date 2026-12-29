import { useLayoutEffect, useRef } from 'react'
import { animate, createTimeline, stagger, svg } from 'animejs'
import { SEAL_STATUS, type SealStatus } from '../lib/labels'
import { prefersReducedMotion } from '../lib/motion'

const TONE: Record<SealStatus, string> = {
  verified: 'text-seal',
  revoked: 'text-void',
  expired: 'text-amber',
  unverified: 'text-muted',
}

const HAND = 'origin-[60px_60px] [transform-box:view-box]'

// DESIGN_SYSTEM.md §1: status is told by shape + symbol + colour, never colour alone.
// `tell` adds the parts that only the story needs; they are invisible before and after it.
function Marks({ status, tell }: { status: SealStatus; tell: boolean }) {
  const ink = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (status) {
    case 'verified':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" {...ink} />
          <circle cx="60" cy="60" r="46" strokeWidth="1.5" {...ink} />
          <path data-draw d="M40 61 L53 74 L80 46" strokeWidth="6" {...ink} />
          {tell && [1, 2].map((n) => <circle key={n} data-wave cx="60" cy="60" r="54" strokeWidth="2" opacity="0" className="origin-center [transform-box:fill-box]" {...ink} />)}
        </>
      )
    case 'revoked':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" {...ink} />
          <circle cx="60" cy="60" r="46" strokeWidth="1.5" {...ink} />
          <path data-draw d="M46 46 L74 74 M74 46 L46 74" strokeWidth="6" {...ink} />
          <path data-strike d="M20 100 L100 20" strokeWidth="3" {...ink} />
        </>
      )
    case 'expired':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="3" strokeDasharray="7 6" {...ink} />
          <circle data-draw cx="60" cy="60" r="20" strokeWidth="4" {...ink} />
          <path data-draw data-minute d="M60 60 V49" strokeWidth="4" className={HAND} {...ink} />
          <path data-draw data-hour d="M60 60 L68 66" strokeWidth="4" className={HAND} {...ink} />
        </>
      )
    case 'unverified':
      return (
        <>
          <circle cx="60" cy="60" r="54" strokeWidth="1.5" {...ink} />
          <path data-draw d="M50 50 A10 10 0 1 1 64 59 C61 61 60 63 60 67" strokeWidth="5" {...ink} />
          <circle data-dot opacity={tell ? 0 : 1} cx="60" cy="79" r="3" fill="currentColor" />
          {tell && <path data-lens d="M71 55 A15 15 0 1 1 41 55 A15 15 0 1 1 71 55 M67 66 L80 79" strokeWidth="5" opacity="0" {...ink} />}
        </>
      )
  }
}

/** Status seal (DESIGN_SYSTEM.md §5). Stamps once on mount; remount it (change `key`) to stamp again.
 *  `tell`: after the stamp, a second or so that shows what the status means (the four cards of StatusLegend, D-090). */
export function StatusSeal({ status, size = 120, stamp = true, tell = false }: { status: SealStatus; size?: number; stamp?: boolean; tell?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !stamp) return
    if (prefersReducedMotion()) {
      const fade = animate(el, { opacity: [0, 1], duration: 200, ease: 'linear' })
      return () => { fade.revert() }
    }
    // The one signature beat: press down (scale 1.15→1, −3°→0, 260ms), then the symbol inks in.
    const tl = createTimeline().add(el, { scale: [1.15, 1], rotate: [-3, 0], opacity: [0, 1], duration: 260, ease: 'out(3)' })
    const parts = (name: string) => el.querySelectorAll(`[data-${name}]`)
    const draw = (name: string, at: string, duration = 320) => tl.add(svg.createDrawable(parts(name)), { draw: ['0 0', '0 1'], duration, ease: 'out(2)' }, at)
    if (tell && status === 'unverified') {
      // A lens looks for the document and finds nothing.
      tl.add(parts('lens'), { opacity: [0, 1], duration: 120, ease: 'linear' }, '-=80')
        .add(parts('lens'), { translateX: [-14, 18, -4], translateY: [-6, 4, 0], duration: 1100, ease: 'inOut(2)' }, '<<')
        .add(parts('lens'), { opacity: 0, duration: 160, ease: 'linear' })
        .add(parts('dot'), { opacity: [0, 1], duration: 160, ease: 'linear' })
      draw('draw', '<<')
    } else draw('draw', '-=80')
    if (status === 'revoked') draw('strike', tell ? '+=120' : '<<', tell ? 700 : 320)
    // The institution's word goes out from the seal.
    if (tell && status === 'verified') tl.add(parts('wave'), { scale: [1, 1.7], opacity: [0.6, 0], duration: 1000, delay: stagger(220), ease: 'out(2)' }, '-=120')
    if (tell && status === 'expired') {
      // Time runs on until the document is past its date.
      tl.add(parts('minute'), { rotate: [-1080, 0], duration: 1500, ease: 'inOut(2)' }, '<<')
        .add(parts('hour'), { rotate: [-90, 0], duration: 1500, ease: 'inOut(2)' }, '<<')
    }
    return () => { tl.revert() }
  }, [stamp, status, tell])

  return (
    <svg ref={ref} viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={SEAL_STATUS[status].label} className={`shrink-0 ${tell ? 'overflow-visible' : ''} ${TONE[status]}`}>
      <Marks status={status} tell={tell} />
    </svg>
  )
}
