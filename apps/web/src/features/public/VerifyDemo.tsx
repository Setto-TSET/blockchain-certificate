import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { animate } from 'animejs'
import { StatusSeal } from '../../components/StatusSeal'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { hasFinePointer, prefersReducedMotion } from '../../lib/motion'

const STATUSES = Object.keys(SEAL_STATUS) as SealStatus[]
// Sample fingerprints for the demo only — clearly labelled "ตัวอย่าง" on screen.
const SAMPLE_HASH: Record<SealStatus, string> = {
  verified: '9f2c4a1e7b3d58c06e1fa92b4d7c3e815a0b6f29d4e8c17b3a5f02e9c6d18b47',
  revoked: '3b7e01d9c4a62f85e0b13c7d94a2f6e8015c3b9d7a4e26f08c1d5b3e9a7f2c64',
  expired: 'c81a5e3f92b07d4c6e2a19f8b05d3c7e41a6f09b2d8e5c3a7f14b06e9d2c58a3',
  unverified: '05e9d2b7a3c16f48e0d92b5c7a3e1f64d8b02c9e7a5f13d6b4c08e2a9f7d3b15',
}
const HEX = '0123456789abcdef'


/** Demo of the verify result: fingerprint is "computed", then the seal stamps down. */
export function VerifyDemo({ ready }: { ready: boolean }) {
  const [status, setStatus] = useState<SealStatus>('verified')
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(false)
  const hashRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)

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

  const choose = (next: SealStatus) => {
    setDone(false)
    setStatus(next)
    setRun((n) => n + 1)
  }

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
    <div className="[perspective:1200px]" data-card>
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

        <div className="flex min-h-[132px] items-center gap-5" aria-live="polite">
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
          <p id="seal-picker" className="mb-2 text-ink-soft">ลองดูผลการตรวจสอบแต่ละแบบ</p>
          <div role="group" aria-labelledby="seal-picker" className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === status}
                onClick={() => choose(s)}
                className="min-h-11 rounded-md border border-ink px-4 text-base transition-[background-color,transform] duration-150 ease-out hover:bg-surface active:translate-y-px aria-pressed:bg-brand aria-pressed:font-semibold"
              >
                {SEAL_STATUS[s].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
