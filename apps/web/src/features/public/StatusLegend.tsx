import { StatusSeal } from '../../components/StatusSeal'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'

const ALL: SealStatus[] = ['verified', 'revoked', 'expired', 'unverified']

/** The four answers a check can give (home page and /verify). */
export function StatusLegend() {
  return (
    <section aria-labelledby="legend">
      <h2 id="legend" className="text-2xl font-semibold">ผลการตรวจสอบมี 4 แบบ</h2>
      <ul className="mt-4 grid grid-cols-1 gap-x-10 md:grid-cols-2">
        {ALL.map((st) => (
          <li key={st} className="flex items-center gap-4 border-b border-rule py-4">
            <StatusSeal status={st} size={48} stamp={false} />
            <span className="flex flex-col"><span className="font-semibold">{SEAL_STATUS[st].label}</span><span className="text-ink-soft">{SEAL_STATUS[st].detail}</span></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
