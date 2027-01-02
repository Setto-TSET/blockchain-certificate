import type { CertStatus } from '../services/certificates'
import { thaiDateTime } from '../lib/format'
import { CERT_STATUS_LABEL } from '../lib/labels'
import { CheckIcon, ClockIcon, CrossIcon } from './ui/Icons'

export type TimelineCert = { status: CertStatus; created_at?: string | null; issued_at: string | null; revoked_at?: string | null; revoke_reason?: string | null }
type Step = { mark: 'done' | 'wait' | 'bad'; title: string; at?: string | null; note?: string | null }

/** What happened to a certificate, oldest first. Only times the database keeps: there is none for storing the file. */
export function timelineOf(c: TimelineCert): Step[] {
  const steps: Step[] = [{ mark: 'done', title: 'สถาบันอัปโหลดเกียรติบัตร', at: c.created_at }]
  // While pending or failed, issued_at is the time of the last attempt (apps/api issue.ts), not a finished record: show no time.
  if (c.status === 'pending') steps.push({ mark: 'wait', title: CERT_STATUS_LABEL.pending })
  else if (c.status === 'failed') steps.push({ mark: 'bad', title: CERT_STATUS_LABEL.failed })
  else steps.push({ mark: 'done', title: 'บันทึกลงบล็อกเชนแล้ว', at: c.issued_at })
  if (c.status === 'revoked') steps.push({ mark: 'bad', title: CERT_STATUS_LABEL.revoked, at: c.revoked_at, note: c.revoke_reason && `เหตุผล: ${c.revoke_reason}` })
  return steps
}

const TONE = { done: 'border-seal text-seal', wait: 'border-amber text-amber', bad: 'border-void text-void' } as const
const ICON = { done: CheckIcon, wait: ClockIcon, bad: CrossIcon } as const

/** For the owner and the institution only, never on a public page (D-080, D-081). */
export function CertTimeline({ cert, heading = true }: { cert: TimelineCert; heading?: boolean }) {
  return (
    <section aria-label="ลำดับเหตุการณ์" className="flex flex-col gap-3">
      {heading && <h3 className="text-xl">ลำดับเหตุการณ์</h3>}
      <ol>
        {timelineOf(cert).map((s) => {
          const Icon = ICON[s.mark]
          return (
            <li key={s.title} className="group relative flex gap-3 pb-4 last:pb-0">
              <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 w-px bg-ink/30 group-last:hidden" />
              <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 bg-paper ${TONE[s.mark]}`}><Icon size={18} /></span>
              <div className="min-w-0 pt-0.5">
                <p className="font-medium">{s.title}</p>
                {s.at && <p className="tabular text-ink-soft">{thaiDateTime(s.at)}</p>}
                {s.note && <p className="wrap-anywhere text-ink-soft">{s.note}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
