import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { animate, createScope, onScroll, stagger } from 'animejs'
import { StatusSeal } from '../../components/StatusSeal'
import { SearchBox } from './SearchBox'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { hasFinePointer, prefersReducedMotion } from '../../lib/motion'

const linkButton = 'inline-flex min-h-11 items-center rounded-md px-5 font-medium transition-[background-color,transform] duration-150 active:scale-[.98]'
const STATUSES = Object.keys(SEAL_STATUS) as SealStatus[]
// Sample fingerprints for the demo only — clearly labelled "ตัวอย่าง" on screen.
const SAMPLE_HASH: Record<SealStatus, string> = {
  verified: '9f2c4a1e7b3d58c06e1fa92b4d7c3e815a0b6f29d4e8c17b3a5f02e9c6d18b47',
  revoked: '3b7e01d9c4a62f85e0b13c7d94a2f6e8015c3b9d7a4e26f08c1d5b3e9a7f2c64',
  expired: 'c81a5e3f92b07d4c6e2a19f8b05d3c7e41a6f09b2d8e5c3a7f14b06e9d2c58a3',
  unverified: '05e9d2b7a3c16f48e0d92b5c7a3e1f64d8b02c9e7a5f13d6b4c08e2a9f7d3b15',
}
const HEX = '0123456789abcdef'

const STEPS = [
  { title: 'สถาบันออกใบรับรอง', body: 'ลายนิ้วมือไฟล์ของใบรับรองแต่ละใบถูกบันทึกไว้บนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้' },
  { title: 'ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน', body: 'ใบรับรองอยู่รวมกับผลงานที่อัปโหลดเอง พร้อมแชร์ลิงก์ให้ผู้อื่นดู' },
  { title: 'ใครก็ตรวจสอบได้', body: 'อัปโหลดไฟล์ต้นฉบับหรือเปิดลิงก์ตรวจสอบ แล้วเห็นผลทันทีโดยไม่ต้องมีบัญชี' },
]

/** Demo of the verify result: fingerprint is "computed", then the seal stamps down. */
function VerifyDemo({ ready }: { ready: boolean }) {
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
        for (let i = settled; i < target.length; i++) out += HEX[Math.floor(Math.random() * 16)]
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
        className="flex flex-col gap-5 rounded-lg border border-rule bg-surface p-6 shadow-card [transform-style:preserve-3d]"
      >
        <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-3">
          <p className="font-medium">ใบรับรอง-ตัวอย่าง.pdf</p>
          <p className="text-sm text-ink-soft">ตัวอย่าง</p>
        </div>

        <div>
          <p className="text-sm text-ink-soft">ลายนิ้วมือไฟล์</p>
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
          <p id="seal-picker" className="mb-2 text-sm text-ink-soft">ลองดูผลการตรวจสอบแต่ละแบบ</p>
          <div role="group" aria-labelledby="seal-picker" className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === status}
                onClick={() => choose(s)}
                className="min-h-11 rounded-md border border-rule px-3 text-base transition-[background-color,border-color,transform] duration-150 hover:border-ink-soft active:scale-[.97] aria-pressed:border-ink aria-pressed:bg-surface-sunk aria-pressed:font-semibold"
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

export function HomePage() {
  const root = useRef<HTMLElement>(null)
  const [introDone, setIntroDone] = useState(prefersReducedMotion)

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return
    const scope = createScope({ root }).add(() => {
      // Headline rises out of a mask line by line, then supporting copy and the demo document unfold.
      animate('[data-line]', { y: ['110%', '0%'], duration: 800, delay: stagger(110), ease: 'out(4)' })
      animate('[data-fade]', { opacity: [0, 1], y: [14, 0], duration: 600, delay: stagger(90, { start: 280 }), ease: 'out(3)' })
      animate('[data-card]', {
        clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)'],
        opacity: [0, 1],
        duration: 900,
        delay: 350,
        ease: 'out(4)',
        onComplete: (a) => {
          for (const t of a.targets) (t as HTMLElement).style.clipPath = ''
          setIntroDone(true)
        },
      })
      // The register list: hairlines rule in, then each entry appears, once, as it scrolls into view.
      const steps = { autoplay: onScroll({ target: '[data-steps]', enter: 'bottom-=12% top', repeat: false }) }
      animate('[data-rule]', { scaleX: [0, 1], duration: 700, delay: stagger(120), ease: 'out(3)', ...steps })
      animate('[data-step]', { opacity: [0, 1], y: [16, 0], duration: 600, delay: stagger(120, { start: 150 }), ease: 'out(3)', ...steps })
    })
    return () => { scope.revert() }
  }, [])

  return (
    <main ref={root} className="mx-auto flex max-w-6xl flex-col px-4 md:px-8">
      <header className="flex min-h-16 items-center justify-between border-b border-rule">
        <p className="font-display text-xl">CertChain</p>
        <nav aria-label="เมนูสาธารณะ" className="flex gap-1">
          <Link to="/verify" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">ตรวจสอบใบรับรอง</Link>
          <Link to="/login" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">เข้าสู่ระบบ</Link>
        </nav>
      </header>

      <section className="grid items-center gap-12 py-14 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div className="flex flex-col gap-6">
          <h1 className="font-display text-4xl leading-[1.35] text-balance md:text-6xl">
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block">แฟ้มสะสมผลงาน</span></span>
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block">และใบรับรอง</span></span>
            <span className="block overflow-hidden pt-[0.12em] pb-[0.08em]"><span data-line className="block">ที่ใครก็ตรวจสอบได้</span></span>
          </h1>
          <p data-fade className="max-w-[46ch] text-lg text-ink-soft">
            ใบรับรองทุกใบบันทึกไว้บนบล็อกเชน สมุดบันทึกที่แก้ย้อนหลังไม่ได้ ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน และใครก็ตรวจสอบได้ด้วยตัวเอง
          </p>
          <div data-fade className="flex flex-wrap gap-3">
            <Link to="/register" className={`${linkButton} bg-ink text-surface hover:bg-ink-soft`}>สมัครใช้งาน</Link>
            <Link to="/login" className={`${linkButton} border border-rule bg-surface hover:border-ink-soft`}>เข้าสู่ระบบ</Link>
          </div>
        </div>
        <VerifyDemo ready={introDone} />
      </section>

      <section aria-labelledby="how" className="pb-24" data-steps>
        <h2 id="how" className="mb-8 font-display text-2xl md:text-3xl">ทำงานอย่างไร</h2>
        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3">
              <span data-rule aria-hidden="true" className="block h-px origin-left bg-ink" />
              <div data-step className="flex flex-col gap-1">
                <p className="font-mono text-sm text-ink-soft">ขั้นที่ {i + 1}</p>
                <h3 className="font-display text-xl">{s.title}</h3>
                <p className="text-ink-soft">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <SearchBox />
    </main>
  )
}
