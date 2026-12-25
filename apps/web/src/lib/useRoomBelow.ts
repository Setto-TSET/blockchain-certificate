import { useLayoutEffect, type RefObject } from 'react'

/**
 * Keeps `--room` on a sticky panel at the height left between its top and the bottom of the window. A panel that starts under
 * the page heading is lower than where it sticks, so a fixed height would leave its bottom, and the buttons there, out of view.
 */
export function useRoomBelow(panel: RefObject<HTMLElement | null>, gap = 16) {
  useLayoutEffect(() => {
    const measure = () => {
      const el = panel.current
      if (el) el.style.setProperty('--room', `${Math.floor(window.innerHeight - el.getBoundingClientRect().top - gap)}px`)
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => { window.removeEventListener('scroll', measure); window.removeEventListener('resize', measure) }
  }) // after every render: what is above the panel may have changed
}
