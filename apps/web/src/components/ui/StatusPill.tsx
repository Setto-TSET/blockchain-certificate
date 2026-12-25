import type { ReactNode } from 'react'
import { CheckIcon, ClockIcon, CrossIcon } from './Icons'

const LOOK = {
  ok: { tone: 'border-field bg-surface-sunk text-ink', Icon: CheckIcon },
  wait: { tone: 'border-field bg-paper text-ink', Icon: ClockIcon },
  bad: { tone: 'border-void bg-paper text-void', Icon: CrossIcon },
  none: { tone: 'border-field bg-paper text-ink', Icon: null },
} as const
export type StatusMark = keyof typeof LOOK

/** A status in a table or panel: always its words, with an icon and a colour beside them. */
export function StatusPill({ mark, children }: { mark: StatusMark; children: ReactNode }) {
  const { tone, Icon } = LOOK[mark]
  return <span className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 ${tone}`}>{Icon && <Icon size={16} className="shrink-0" />}{children}</span>
}
