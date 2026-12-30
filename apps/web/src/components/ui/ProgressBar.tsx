/** How far work is, when that is known. `running`: a band of light says it still goes on while the number stands still (D-092). `text`: the state in words. */
export function ProgressBar({ label, value, max = 100, text, running = false, className = 'h-2' }: { label: string; value: number; max?: number; text?: string; running?: boolean; className?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text} data-running={running ? '' : undefined}
      className={`relative overflow-hidden rounded-full bg-surface-sunk ${className}`}>
      <div className="h-full rounded-full bg-primary transition-transform duration-300 ease-out" style={{ transform: `translateX(-${100 - (max > 0 ? (value / max) * 100 : 0)}%)` }} />
    </div>
  )
}
