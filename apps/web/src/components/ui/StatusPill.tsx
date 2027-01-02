import type { ReactNode } from 'react'
import { CheckIcon, ClockIcon, CrossIcon } from './Icons'

const LOOK = {
  ok: { tone: 'text-ink', Icon: CheckIcon },
  wait: { tone: 'rounded-full border border-field bg-paper px-3 text-ink', Icon: ClockIcon },
  bad: { tone: 'rounded-full border border-void bg-paper px-3 text-void', Icon: CrossIcon },
  none: { tone: 'text-ink-soft', Icon: null },
} as const
export type StatusMark = keyof typeof LOOK

/** A status in a table or panel: always its words. Only one that waits or is refused gets a pill, so it stands out in a list (D-095). */
export function StatusPill({ mark, children }: { mark: StatusMark; children: ReactNode }) {
  const { tone, Icon } = LOOK[mark]
  return <span className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap ${tone}`}>{Icon && <Icon size={16} className="shrink-0" />}{children}</span>
}
