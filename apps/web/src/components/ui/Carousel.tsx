import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { ChevronRightIcon } from './Icons'

/** Page maths kept pure: jsdom has no layout, so tests feed widths in directly. The last page may be partial,
 * so "at the end of the track" always counts as the last page. */
export function pageInfo(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  if (clientWidth <= 0 || scrollWidth <= clientWidth) return { page: 0, pages: 1 }
  const pages = Math.ceil(scrollWidth / clientWidth)
  const end = scrollWidth - clientWidth
  const page = scrollLeft >= end - 1 ? pages - 1 : Math.round(scrollLeft / clientWidth)
  return { page, pages }
}

/** About 1.15 cards on a phone (the next card peeks in), 2.5 on a tablet, 3.5 on a desktop (spec §2.1). */
const SLIDE = 'w-[85%] sm:w-[45%] md:w-[38%] lg:w-[27%]'
const ARROW = 'grid size-11 place-items-center rounded-full border border-ink bg-paper transition-colors duration-150 ease-out hover:bg-brand disabled:opacity-40 disabled:hover:bg-paper'

/** Shoppe "Story + Dots" (D-064): a native scroll-snap row with dots and arrows. No autoplay. */
export function Carousel<T>({ label, items, itemKey, renderItem, slideClass = SLIDE }: {
  label: string; items: T[]; itemKey: (item: T) => string; renderItem: (item: T, index: number) => ReactNode; slideClass?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [{ page, pages }, setInfo] = useState({ page: 0, pages: 1 })
  const [announce, setAnnounce] = useState('')

  const measure = useCallback(() => {
    const el = track.current
    if (el) setInfo(pageInfo(el.scrollLeft, el.scrollWidth, el.clientWidth))
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    let frame = 0
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    el.addEventListener('scroll', onScroll, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    return () => { el.removeEventListener('scroll', onScroll); resize?.disconnect(); cancelAnimationFrame(frame) }
  }, [measure, items.length])

  const goTo = (i: number) => {
    const el = track.current
    if (!el) return
    const target = Math.max(0, Math.min(i, pages - 1))
    el.scrollTo({ left: Math.min(target * el.clientWidth, el.scrollWidth - el.clientWidth), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setInfo({ page: target, pages })
    setAnnounce(`หน้า ${target + 1} จาก ${pages}`)
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(page + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(page - 1) }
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
          <div className="flex flex-wrap items-center">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} type="button" onClick={() => goTo(i)} aria-label={`ไปหน้า ${i + 1}`} aria-current={i === page ? 'true' : undefined}
                className="grid min-h-11 min-w-11 place-items-center">
                {/* Current dot is longer, not only darker: the state does not rely on colour. */}
                <span aria-hidden="true" className={`block h-2.5 rounded-full border border-ink transition-[width,background-color] duration-200 ease-out ${i === page ? 'w-8 bg-ink' : 'w-2.5 bg-paper'}`} />
              </button>
            ))}
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => goTo(page - 1)} disabled={page === 0} aria-label="เลื่อนไปก่อนหน้า" className={ARROW}><ChevronRightIcon className="rotate-180" /></button>
            <button type="button" onClick={() => goTo(page + 1)} disabled={page === pages - 1} aria-label="เลื่อนไปถัดไป" className={ARROW}><ChevronRightIcon /></button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="sr-only">{announce}</p>
    </div>
  )
}
