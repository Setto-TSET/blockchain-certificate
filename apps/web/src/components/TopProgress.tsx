import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useHandOver } from '../lib/motion'
import { BrandMark } from './BrandMark'

/**
 * Thin bar across the top of the window while something loads (page chunks, queries, saves). We never know how long
 * a load takes, so it creeps towards 90% and jumps to 100% when done. Waits 200 ms first so quick loads don't flash it.
 */
export function LoadingBar({ phase }: { phase: 'run' | 'done' }) {
  return (
    <div role="progressbar" aria-label="กำลังโหลด" aria-busy={phase === 'run'} data-phase={phase}
      className="top-progress pointer-events-none fixed inset-x-0 top-0 z-[60] h-1 origin-left bg-ink" />
  )
}

/** App-wide: shows the bar whenever React Query is fetching or saving anything, except background polls (`meta: { quiet: true }`). */
export function TopProgress() {
  const busy = useIsFetching({ predicate: (q) => !q.meta?.quiet }) + useIsMutating() > 0
  return <DelayedBar busy={busy} />
}

/** Shows the bar after 200 ms of `busy`, completes it when `busy` ends. Used directly by Suspense fallbacks (always busy). */
export function DelayedBar({ busy }: { busy: boolean }) {
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle')
  useEffect(() => {
    if (busy) {
      const t = setTimeout(() => setPhase('run'), 200)
      return () => clearTimeout(t)
    }
    const done = setTimeout(() => setPhase((p) => (p === 'run' ? 'done' : p)), 0)
    const idle = setTimeout(() => setPhase('idle'), 450)
    return () => { clearTimeout(done); clearTimeout(idle) }
  }, [busy])
  return phase === 'idle' ? null : <LoadingBar phase={phase} />
}

/** A page that is being fetched, inside the frame of its zone: the top bar, and the mark drawing itself (D-092). A whole window has FullPageLoading. */
export function PageLoading() {
  const ref = useHandOver<HTMLDivElement>()
  return (
    <div ref={ref} className="grid min-h-[50dvh] place-items-center">
      <DelayedBar busy />
      <p role="status" className="sr-only">กำลังโหลด…</p>
      <div className="skeleton"><BrandMark className="mark-draw size-16" /></div>
    </div>
  )
}
