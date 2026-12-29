import type { ReactNode } from 'react'

/**
 * An empty list or result (DESIGN_SYSTEM §5, §6 "no dead end"): what is missing, what to do about it, and at most one
 * button that takes the person there.
 */
export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-start gap-5 rounded-lg bg-paper p-6 shadow-card sm:flex-row sm:items-center sm:gap-6">
      {/* An empty folder with a sheet still to come. */}
      <svg aria-hidden="true" viewBox="0 0 88 72" width="88" height="72" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="shrink-0 text-ink-soft">
        <path d="M10 32V18a4 4 0 0 1 4-4h16l6 6h38a4 4 0 0 1 4 4v8" className="fill-surface-sunk" />
        <rect x="24" y="5" width="40" height="40" rx="4" strokeDasharray="5 5" className="sheet-up fill-paper" />
        <path d="M5 32h78l-6 33a4 4 0 0 1-4 3H15a4 4 0 0 1-4-3z" className="fill-surface" />
      </svg>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p className="font-display text-xl">{title}</p>
        {children && <div className="max-w-[60ch] text-ink-soft">{children}</div>}
        {action}
      </div>
    </div>
  )
}
