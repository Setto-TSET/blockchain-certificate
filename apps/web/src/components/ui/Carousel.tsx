import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { ChevronRightIcon } from './Icons'

/** Page maths kept pure: jsdom has no layout, so tests feed widths in directly. A page is `step` px (a whole number of
 * slides, so no card is skipped); the last page may be partial, so "at the end of the track" counts as the last page. */
export function pageInfo(scrollLeft: number, scrollWidth: number, clientWidth: number, step: number) {
  if (clientWidth <= 0 || step <= 0 || scrollWidth <= clientWidth) return { page: 0, pages: 1 }
  const end = scrollWidth - clientWidth
  const pages = Math.ceil(end / step) + 1
  const page = scrollLeft >= end - 1 ? pages - 1 : Math.min(pages - 1, Math.round(scrollLeft / step))
  return { page, pages }
}

/** Slide pitch is read from the DOM (widths are percentages); a page holds as many whole slides as fit the viewport. */
function layout(el: HTMLElement) {
  const [a, b] = [el.children[0], el.children[1]] as (HTMLElement | undefined)[]
  const gap = a && b ? b.offsetLeft - a.offsetLeft : 0
  const pitch = gap > 0 ? gap : el.clientWidth
  const perPage = Math.max(1, Math.floor(el.clientWidth / pitch))
  return { perPage, step: perPage * pitch }
}

/** About 1.15 cards on a phone (the next card peeks in), 2.5 on a tablet, 3.5 on a desktop (spec §2.1). */
const SLIDE = 'w-[85%] sm:w-[45%] md:w-[38%] lg:w-[27%] xl:w-[22%] 2xl:w-[18%]'
const ARROW = 'grid size-11 place-items-center rounded-full border border-field bg-paper transition-colors duration-150 ease-out hover:bg-brand disabled:opacity-40 disabled:hover:bg-paper'

/** Shoppe "Story + Dots" (D-064): a native scroll-snap row with dots and arrows. No autoplay. */
export function Carousel<T>({ label, items, itemKey, renderItem, slideClass = SLIDE }: {
  label: string; items: T[]; itemKey: (item: T) => string; renderItem: (item: T, index: number) => ReactNode; slideClass?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [{ page, pages }, setInfo] = useState({ page: 0, pages: 1 })
  // Worm dots (D-072): remember which way the page moved, so the indicator stretches ahead and its tail catches up.
  const [worm, setWorm] = useState({ page: 0, forward: true })
  if (worm.page !== page) setWorm({ page, forward: page > worm.page })
  const [announce, setAnnounce] = useState('')

  // While a smooth scroll runs, keep the page we are heading to instead of the in-between ones.
  const pending = useRef<{ page: number; left: number } | null>(null)
  const settle = useRef(0)

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    const next = pageInfo(el.scrollLeft, el.scrollWidth, el.clientWidth, layout(el).step)
    const p = pending.current
    if (p && Math.abs(el.scrollLeft - p.left) >= 1) setInfo({ page: Math.min(p.page, next.pages - 1), pages: next.pages })
    else { pending.current = null; setInfo(next) }
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    let frame = 0
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    el.addEventListener('scroll', onScroll, { passive: true })
    const onEnd = () => { pending.current = null; measure() }
    el.addEventListener('scrollend', onEnd)
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    return () => { el.removeEventListener('scroll', onScroll); el.removeEventListener('scrollend', onEnd); clearTimeout(settle.current); resize?.disconnect(); cancelAnimationFrame(frame) }
  }, [measure, items.length])

  const goTo = (i: number, focus = false) => {
    const el = track.current
    if (!el) return
    const { perPage, step } = layout(el)
    const target = Math.max(0, Math.min(i, pages - 1))
    const left = Math.min(target * step, el.scrollWidth - el.clientWidth)
    pending.current = { page: target, left }
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => { pending.current = null; measure() }, 600)
    el.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setInfo({ page: target, pages })
    setAnnounce(`หน้า ${target + 1} จาก ${pages}`)
    // Keys: focus follows the page, otherwise it stays on a card that has scrolled out of view.
    if (focus) el.children[target * perPage]?.querySelector<HTMLElement>('a,button')?.focus({ preventScroll: true })
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(page + 1, true) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(page - 1, true) }
  }

  if (items.length === 0) return null
  return (
    <div role="region" aria-roledescription="carousel" aria-label={label} className="flex flex-col gap-4">
      {/* Inner padding keeps the hover lift, block shadow and focus outline inside the scroll box. */}
      {/* Divs, not ul/li: a list may only hold list items, and each slide needs role="group". */}
      <div ref={track} onKeyDown={onKey}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pt-2 pb-4 [scrollbar-width:none] md:-mx-2 md:scroll-px-2 md:gap-6 md:px-2 [&::-webkit-scrollbar]:hidden">
        {items.map((item, i) => (
          <div key={itemKey(item)} role="group" aria-roledescription="slide" aria-label={`${i + 1} จาก ${items.length}`} className={`shrink-0 snap-start ${slideClass}`}>
            {renderItem(item, i)}
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <div className="relative flex items-center max-sm:hidden">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} type="button" onClick={() => goTo(i)} aria-label={`ไปหน้า ${i + 1}`} aria-current={i === page ? 'true' : undefined}
                className="grid min-h-11 min-w-11 place-items-center">
                <span aria-hidden="true" className="block h-2.5 w-2.5 rounded-full border border-field bg-paper" />
              </button>
            ))}
            {/* Current dot is longer, not only darker: the state does not rely on colour. Slots are 44px (min-w-11). */}
            <span aria-hidden="true" data-worm className="pointer-events-none absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full border border-field bg-ink"
              style={{
                left: page * 44 + 6, right: (pages - 1 - page) * 44 + 6,
                transition: worm.forward
                  ? 'right 240ms var(--ease-out), left 240ms var(--ease-out) 110ms'
                  : 'left 240ms var(--ease-out), right 240ms var(--ease-out) 110ms',
              }} />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="mr-2 text-base tabular sm:hidden">{page + 1} / {pages}</span>
            <button type="button" onClick={() => goTo(page - 1)} disabled={page === 0} aria-label="เลื่อนไปก่อนหน้า" className={ARROW}><ChevronRightIcon className="rotate-180" /></button>
            <button type="button" onClick={() => goTo(page + 1)} disabled={page === pages - 1} aria-label="เลื่อนไปถัดไป" className={ARROW}><ChevronRightIcon /></button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="sr-only">{announce}</p>
    </div>
  )
}
