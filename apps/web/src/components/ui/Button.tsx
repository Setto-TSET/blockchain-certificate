import { useEffect, useRef, type ButtonHTMLAttributes, type PointerEvent } from 'react'
import { prefersReducedMotion } from '../../lib/motion'

type Variant = 'primary' | 'secondary' | 'brand' | 'danger'
/** `pulse`: bump it after a successful save and the button sends out one green ring (D-078, "pulse to confirm"). */
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; pulse?: number }

/** On phones a label too long for its space wraps between Thai words; the ripple needs overflow-hidden, which would cut it off.
 * In a table it stays on one line, because the table scrolls sideways.
 * Capsule buttons; a press nudges the button down 1px. */
const LOOK: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary enabled:hover:bg-primary-hover',
  secondary: 'border border-field bg-paper text-ink enabled:hover:bg-surface',
  brand: 'bg-brand text-ink enabled:hover:brightness-95',
  danger: 'bg-void text-on-void enabled:hover:brightness-95',
}

/** Ripple (D-066): a soft circle of the text colour spreads from the press point and removes itself. */
function ripple(e: PointerEvent<HTMLButtonElement>) {
  const b = e.currentTarget
  if (b.disabled || b.getAttribute('aria-disabled') === 'true' || e.button !== 0 || prefersReducedMotion()) return
  const r = b.getBoundingClientRect()
  const size = Math.max(r.width, r.height)
  const s = document.createElement('span')
  s.className = 'ripple'
  s.setAttribute('aria-hidden', 'true')
  s.style.width = s.style.height = `${size}px`
  s.style.left = `${e.clientX - r.left}px`
  s.style.top = `${e.clientY - r.top}px`
  s.addEventListener('animationend', () => s.remove(), { once: true })
  b.appendChild(s)
}

export function Button({ variant = 'primary', loading = false, pulse = 0, disabled, className = '', children, onPointerDown, onFocus, onBlur, ...rest }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const b = ref.current
    if (!pulse || !b) return
    b.classList.remove('pulse-ok')
    void b.offsetWidth // restart the animation when saved twice in a row
    b.classList.add('pulse-ok')
  }, [pulse])
  // Disabling a focused button drops the focus to body, so it is taken back when loading ends and nobody moved on.
  // A blur while disabled is that drop, not the person leaving.
  const focused = useRef(false)
  useEffect(() => {
    const b = ref.current
    if (loading || !b) return
    if (focused.current && !b.disabled && document.activeElement === document.body) b.focus({ preventScroll: true })
    focused.current = document.activeElement === b
  }, [loading])
  return (
    <button
      {...rest}
      ref={ref}
      onAnimationEnd={(e) => { if (e.animationName === 'pulse-ok') e.currentTarget.classList.remove('pulse-ok') }}
      disabled={disabled || loading}
      onFocus={(e) => { focused.current = true; onFocus?.(e) }}
      onBlur={(e) => { if (!e.currentTarget.disabled) focused.current = false; onBlur?.(e) }}
      aria-busy={loading || undefined}
      onPointerDown={(e) => { ripple(e); onPointerDown?.(e) }}
      className={`relative isolate overflow-hidden inline-flex min-h-12 min-w-min max-w-full items-center justify-center gap-2 rounded-full px-6 py-2 text-center text-base text-balance sm:whitespace-nowrap [td_&]:whitespace-nowrap font-medium transition-[background-color,transform,box-shadow] duration-150 ease-out enabled:active:translate-y-px disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-ink-soft disabled:bg-surface-sunk disabled:text-ink-soft disabled:shadow-none aria-disabled:cursor-not-allowed aria-disabled:border aria-disabled:border-dashed aria-disabled:border-ink-soft aria-disabled:bg-surface-sunk! aria-disabled:text-ink-soft aria-disabled:shadow-none aria-disabled:active:translate-y-0! ${LOOK[variant]} ${className}`}
    >
      {/* D-067: the label stays (no width jump); a small ring spins before it and screen readers hear the busy state. */}
      {loading && <><span aria-hidden="true" className="spinner" /><span className="sr-only">กำลังดำเนินการ</span></>}
      {children}
    </button>
  )
}
