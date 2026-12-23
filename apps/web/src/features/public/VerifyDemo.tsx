import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { animate } from 'animejs'
import { StatusSeal } from '../../components/StatusSeal'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { hasFinePointer, prefersReducedMotion } from '../../lib/motion'

const STATUSES = Object.keys(SEAL_STATUS) as SealStatus[]
// Sample fingerprints for the demo only — clearly labelled "ตัวอย่าง" on screen.
// Shortened like a wallet address: 64 hex characters mean nothing to a visitor (review #18).
const SAMPLE_HASH: Record<SealStatus, string> = {
  verified: '9f2c4a…d18b47',
  revoked: '3b7e01…7f2c64',
  expired: 'c81a5e…2c58a3',
  unverified: '05e9d2…7d3b15',
}
const HEX = '0123456789abcdef'
/** How long each result stays up before the demo moves to the next status on its own (D-072). */
const HOLD_MS = 4200


/** Demo of the verify result: fingerprint is "computed", then the seal stamps down. Once ready it walks through the
 * four statuses by itself (D-072): it pauses on hover/focus and off screen, stops for good when the visitor picks a
 * status, has a pause button (WCAG 2.2.2), and never runs under reduced motion. */
export function VerifyDemo({ ready }: { ready: boolean }) {
  const [status, setStatus] = useState<SealStatus>('verified')
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(false)
  const [auto, setAuto] = useState(() => !prefersReducedMotion())
  const [held, setHeld] = useState(false)
  const [seen, setSeen] = useState(false)
  const hashRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = hashRef.current
    if (!ready || !el) return
    const target = SAMPLE_HASH[status]
    if (prefersReducedMotion()) return
    // Characters settle left→right while the rest keep shuffling, like a hash being computed.
    const progress = { p: 0 }
    const scramble = animate(progress, {
      p: target.length,
      duration: 900,
      ease: 'inOut(2)',
      onUpdate: () => {
        const settled = Math.floor(progress.p)
        let out = target.slice(0, settled)
        // Decorative scramble only; crypto keeps Sonar S2245 quiet and costs nothing here.
        const noise = crypto.getRandomValues(new Uint8Array(Math.max(0, target.length - settled)))
        for (let i = settled; i < target.length; i++) out += HEX[noise[i - settled]! % 16]
        el.textContent = out
      },
      onComplete: () => {
        el.textContent = target
        setDone(true)
      },
    })
    return () => { scramble.pause() }
  }, [ready, status, run])

  // Off screen the demo waits, so a visitor never scrolls back to a status they did not see change.
  useEffect(() => {
    const el = cardRef.current
    if (!auto || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setSeen(Boolean(e?.isIntersecting)), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [auto])

  // Segment slide: one lime block glides under the chosen chip (it sits lower, like the chip pressed into its shadow).
  useLayoutEffect(() => {
    const box = chipsRef.current
    const mark = markRef.current
    if (!box || !mark) return
    const place = () => {
      const chip = box.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (!chip) return
      mark.style.width = `${chip.offsetWidth}px`
      mark.style.height = `${chip.offsetHeight}px`
      mark.style.transform = `translate3d(${chip.offsetLeft}px, ${chip.offsetTop + 3}px, 0)`
    }
    place()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    ro?.observe(box)
    return () => ro?.disconnect()
  }, [status])

  const choose = (next: SealStatus) => {
    setDone(false)
    setStatus(next)
    setRun((n) => n + 1)
  }
  const pick = (next: SealStatus) => {
    setAuto(false)
    choose(next)
  }
  const advance = () => choose(STATUSES[(STATUSES.indexOf(status) + 1) % STATUSES.length]!)
  const playing = auto && ready && done
  const paused = held || !seen

  // Gentle tilt toward the pointer (≤4°), mouse/trackpad only.
  const tilt = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el || e.pointerType !== 'mouse' || !hasFinePointer() || prefersReducedMotion()) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    animate(el, { rotateY: x * 8, rotateX: y * -8, duration: 500, ease: 'out(3)' })
  }, [])
  const untilt = useCallback(() => {
    if (cardRef.current) animate(cardRef.current, { rotateX: 0, rotateY: 0, duration: 600, ease: 'out(3)' })
  }, [])

  return (
    <div className="[perspective:1200px]" data-card
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHeld(true) }} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false) }}>
      <div
        ref={cardRef}
        onPointerMove={tilt}
        onPointerLeave={untilt}
        className="flex flex-col gap-5 rounded-lg bg-paper p-6 shadow-card md:p-8 [transform-style:preserve-3d]"
      >
        <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-3">
          <p className="font-medium">เกียรติบัตร-ตัวอย่าง.pdf</p>
          <p className="text-ink-soft">ตัวอย่าง</p>
        </div>

        <div>
          <p className="text-ink-soft">ลายนิ้วมือไฟล์</p>
          <code ref={hashRef} className="block break-all font-mono text-sm leading-relaxed text-ink tabular-nums">
            {SAMPLE_HASH[status]}
          </code>
        </div>

        {/* Only the visitor's own choice is announced; the self-running walk would talk over everything else. */}
        <div className="flex min-h-[132px] items-center gap-5" aria-live={auto ? 'off' : 'polite'}>
          {done || (ready && prefersReducedMotion()) ? (
            <>
              <StatusSeal key={`${status}-${run}`} status={status} size={112} />
              <div>
                <p className="font-display text-2xl">{SEAL_STATUS[status].label}</p>
                <p className="text-ink-soft">{SEAL_STATUS[status].detail}</p>
              </div>
            </>
          ) : (
            <p className="text-ink-soft">กำลังตรวจสอบ…</p>
          )}
        </div>

        <div className="border-t border-rule pt-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p id="seal-picker" className="text-ink-soft">ลองดูผลการตรวจสอบแต่ละแบบ</p>
            {auto && (
              <button type="button" onClick={() => setAuto(false)} aria-label="หยุดสลับอัตโนมัติ" title="หยุดสลับอัตโนมัติ"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-field transition-colors duration-150 hover:bg-surface">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="2" y="1" width="3.5" height="12" rx="1" /><rect x="8.5" y="1" width="3.5" height="12" rx="1" /></svg>
              </button>
            )}
          </div>
          <div ref={chipsRef} role="group" aria-labelledby="seal-picker" className="relative isolate flex flex-wrap gap-x-2 gap-y-3 pb-1">
            <span ref={markRef} aria-hidden="true" className="seal-mark absolute left-0 top-0 -z-10 rounded-full bg-brand" />
            {STATUSES.map((s) => {
              const on = s === status
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(s)}
                  className="chip-press relative min-h-11 overflow-hidden rounded-full px-4 text-base aria-pressed:font-semibold"
                >
                  {SEAL_STATUS[s].label}
                  {/* Time left on this status before the demo moves on; it freezes while paused. */}
                  {on && playing && (
                    <span key={run} aria-hidden="true" onAnimationEnd={advance}
                      className="seal-timer absolute inset-x-0 bottom-0 h-1 origin-left bg-ink"
                      style={{ animationDuration: `${HOLD_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }} />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
