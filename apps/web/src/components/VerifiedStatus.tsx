import { DocMarkBadge } from './CertThumb'

/** D-042: verification tick + who gave it ("ยืนยันโดย …"), in one place so every screen says it the same way. */
export function VerifiedStatus({ verified, by, at, tone = 'light' }: { verified: boolean; by?: string | null; at?: string | null; tone?: 'light' | 'dark' }) {
  const muted = tone === 'dark' ? 'text-on-dark/70' : 'text-ink-soft'
  if (!verified) return <span className={muted}>ยังไม่ผ่านการยืนยัน</span>
  const when = at ? new Date(at).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : null
  return (
    <span className="inline-flex items-start gap-2">
      <DocMarkBadge mark="ok" size="sm" />
      <span className="flex flex-col leading-snug">
        <span className="font-medium">ผ่านการยืนยัน</span>
        {(by || when) && <span className={muted}>{by ? `ยืนยันโดย ${by}` : ''}{by && when ? ' · ' : ''}{when ?? ''}</span>}
      </span>
    </span>
  )
}
