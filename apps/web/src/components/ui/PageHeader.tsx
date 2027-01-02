import { KeepWords } from './KeepWords'
import type { ReactNode } from 'react'
import { SectionLabel } from './SectionLabel'

/** Zone page heading: a plain bold title (no lime slab: D-077 keeps lime for status and primary actions), an optional lead and actions on the right.
 *  `page-heading` takes the focus when a button goes away (lib/focus.ts). */
export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-3">
        <SectionLabel as="h1" id="page-heading" tabIndex={-1} tone="plain" className="text-[2.25rem] md:text-[2.5rem]">{title}</SectionLabel>
        {lead && <p className="max-w-[60ch] text-ink-soft"><KeepWords>{lead}</KeepWords></p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  )
}
