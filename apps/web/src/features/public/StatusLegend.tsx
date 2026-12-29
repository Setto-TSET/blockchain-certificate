import { useEffect, useId, useRef, useState } from 'react'
import { StatusSeal } from '../../components/StatusSeal'
import { FlipIcon } from '../../components/ui/Icons'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { prefersReducedMotion } from '../../lib/motion'

const ALL: SealStatus[] = ['verified', 'revoked', 'expired', 'unverified']
const GROUND: Record<SealStatus, string> = { verified: 'bg-seal/12', revoked: 'bg-void/12', expired: 'bg-amber/12', unverified: 'bg-muted/12' }

const SIDE = 'flex overflow-hidden rounded-lg bg-paper shadow-card backface-hidden [grid-area:1/1] print:transform-none'

/** The seal is stamped when the card comes into view, one card after another, and again under the mouse. The meaning is on
 *  the back (D-090): the button lies over both sides and does not turn, so it cannot slip away from under the mouse. */
function ResultCard({ status, order }: { status: SealStatus; order: number }) {
  const card = useRef<HTMLLIElement>(null)
  const [still] = useState(prefersReducedMotion)
  const [stamps, setStamps] = useState(0)
  const [turned, setTurned] = useState(false)
  const back = useId()

  useEffect(() => {
    if (still) return
    let wait: number | undefined
    const view = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return
      view.disconnect()
      wait = window.setTimeout(() => setStamps(1), 150 + order * 120)
    }, { threshold: 0.5 })
    view.observe(card.current!)
    return () => { view.disconnect(); window.clearTimeout(wait) }
  }, [still, order])

  return (
    <li ref={card} onPointerEnter={(e) => { if (stamps > 0 && !turned && e.pointerType !== 'touch') setStamps(stamps + 1) }}
      className="group relative perspective-[1000px]">
      <button type="button" aria-expanded={turned} aria-controls={back} onClick={() => setTurned(!turned)}
        className="absolute inset-0 z-10 cursor-pointer rounded-lg print:hidden"><span className="sr-only">{SEAL_STATUS[status].label}</span></button>
      <div className={`grid h-full min-h-32 transition-transform duration-500 ease-(--ease-out) transform-3d md:min-h-60 print:block print:transform-none ${turned ? 'rotate-y-180' : 'group-hover:rotate-y-12'}`}>
        {/* The button says the name of this side. */}
        <div aria-hidden="true" className={`${SIDE} md:flex-col`}>
          <div className={`grid w-32 shrink-0 place-items-center overflow-hidden md:w-full md:grow ${GROUND[status]}`}>
            <span className={`flex print:opacity-100 ${still || stamps > 0 ? '' : 'opacity-0'}`}>
              <StatusSeal key={stamps} status={status} size={104} stamp={stamps > 0} tell={!still} />
            </span>
          </div>
          <div className="flex min-w-0 grow items-center justify-between gap-3 p-4 md:grow-0 md:px-6">
            <span className="text-xl font-semibold">{SEAL_STATUS[status].label}</span>
            <FlipIcon className="shrink-0 text-ink-soft print:hidden" />
          </div>
        </div>
        <div id={back} inert={!turned} className={`${SIDE} rotate-y-180 flex-col justify-center gap-1 p-5 md:gap-3 md:p-6`}>
          <p className="flex items-center justify-between gap-3 text-xl font-semibold">{SEAL_STATUS[status].label}<FlipIcon className="shrink-0 text-ink-soft print:hidden" /></p>
          <p className="text-ink-soft">{SEAL_STATUS[status].detail}</p>
        </div>
      </div>
    </li>
  )
}

/** The four answers a check can give (home page and /verify). */
export function StatusLegend() {
  return (
    <section aria-labelledby="legend">
      <h2 id="legend" className="text-2xl font-semibold">ผลการตรวจสอบมี 4 แบบ</h2>
      <p className="mt-1 text-ink-soft print:hidden">กดการ์ดเพื่ออ่านความหมาย</p>
      <ul className="stagger mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-4">
        {ALL.map((status, i) => <ResultCard key={status} status={status} order={i} />)}
      </ul>
    </section>
  )
}
