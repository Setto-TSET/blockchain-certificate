import type { ReactNode } from 'react'
import { SectionLabel } from './SectionLabel'

/** Zone page heading: the title on a lime label, an optional lead and actions on the right. */
export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-3">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.5rem]">{title}</SectionLabel>
        {lead && <p className="max-w-[60ch] text-ink-soft">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  )
}
