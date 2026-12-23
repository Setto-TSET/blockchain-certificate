import { useEffect, useRef } from 'react'

type Props = { value: string; onChange: (value: string) => void; disabled?: boolean; autoFocus?: boolean }

/** Six boxes holding one contiguous code; they shrink together so all six fit a phone popup; focus always moves to the next empty box. */
export function OtpInput({ value, onChange, disabled, autoFocus }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  // focus() fires onFocus before the parent re-renders, so handlers read the latest code from here, not from props.
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  // Focus the first box once when asked (programmatic, not the autoFocus attribute — Sonar S9379).
  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus()
  }, [autoFocus])

  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(i, 5))]?.focus()
  const commit = (next: string, focusIndex: number) => {
    latest.current = next
    onChange(next)
    focusAt(focusIndex)
  }

  return (
    <div role="group" aria-label="รหัสยืนยัน 6 หลัก" className="flex gap-1.5 sm:gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          aria-label={`รหัสหลักที่ ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          disabled={disabled}
          value={value[i] ?? ''}
          className="h-12 w-11 min-w-0 rounded-md border border-field bg-paper text-center font-mono text-xl"
          onFocus={() => {
            if (i > latest.current.length) focusAt(latest.current.length)
          }}
          onChange={(e) => {
            const current = latest.current
            const digits = e.target.value.replace(/\D/g, '')
            if (digits.length >= 6) {
              commit(digits.slice(0, 6), 5)
              return
            }
            const ch = digits.slice(-1)
            if (!ch) return
            const pos = Math.min(i, current.length)
            commit((current.slice(0, pos) + ch + current.slice(pos + 1)).slice(0, 6), pos + 1)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Backspace') return
            e.preventDefault()
            const current = latest.current
            const pos = current[i] ? i : i - 1
            if (pos < 0) return
            commit(current.slice(0, pos) + current.slice(pos + 1), pos)
          }}
          onPaste={(e) => {
            const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (!digits) return
            e.preventDefault()
            commit(digits, digits.length)
          }}
        />
      ))}
    </div>
  )
}
