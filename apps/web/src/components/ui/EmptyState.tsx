import type { ReactNode } from 'react'

/**
 * An empty list or result (DESIGN_SYSTEM §5, §6 "no dead end"): what is missing, what to do about it, and at most one
 * button that takes the person there.
 */
export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-start gap-3 rounded-lg border border-ink bg-paper p-6">
      <p className="font-display text-xl">{title}</p>
      {children && <div className="max-w-[60ch] text-ink-soft">{children}</div>}
      {action}
    </div>
  )
}
