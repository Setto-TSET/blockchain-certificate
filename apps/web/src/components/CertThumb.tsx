import { useQuery } from '@tanstack/react-query'
import { Img } from './ui/Img'
import { certificateUrl, type CertStatus } from '../services/certificates'

/** Corner mark from the book (figs 20, 30): ✓ verified on chain, ? not found / waiting, ✕ revoked. */
export type DocMark = 'ok' | 'unknown' | 'revoked'
export function markOf(status: CertStatus | null | undefined): DocMark {
  if (status === 'verified' || status === 'unclaimed') return 'ok'
  if (status === 'revoked') return 'revoked'
  return 'unknown'
}
const MARK_LABEL: Record<DocMark, string> = { ok: 'ผ่านการยืนยัน', unknown: 'ยังไม่พบข้อมูลบนบล็อกเชน', revoked: 'ถูกเพิกถอน' }

/** `label` replaces the usual words, for a place that can say more (who confirmed it). */
export function DocMarkBadge({ mark, size = 'md', label = MARK_LABEL[mark] }: { mark: DocMark; size?: 'sm' | 'md'; label?: string }) {
  const cls = mark === 'ok' ? 'bg-seal text-on-primary' : mark === 'revoked' ? 'bg-void text-on-void' : 'bg-primary text-on-primary'
  return (
    <span role="img" aria-label={label} title={label} className={`grid ${size === 'sm' ? 'size-6' : 'size-8'} shrink-0 place-items-center rounded-full border-2 border-paper ${cls}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {mark === 'ok' && <path d="M5 12.5l4.5 4.5L19 7.5" />}
        {mark === 'revoked' && <path d="M6 6l12 12M18 6L6 18" />}
        {mark === 'unknown' && <><path d="M9.2 9a3 3 0 015.6 1.2c0 2-2.8 2.4-2.8 4.3" /><path d="M12 18.5h.01" /></>}
      </svg>
    </span>
  )
}

/** A certificate drawn in the world's line weight, for files without an image preview (PDF). */
export function CertGlyph() {
  return (
    <svg viewBox="0 0 120 84" className="h-auto w-3/4 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="4" width="112" height="70" rx="6" className="fill-paper" />
      <rect x="11" y="11" width="98" height="56" rx="3" strokeWidth="1.5" />
      <path d="M36 25h48M28 36h64M28 45h40" />
      <circle cx="88" cy="54" r="9" className="fill-brand" />
      <path d="M83 62l-3 12 8-4 8 4-3-12" className="fill-brand" />
    </svg>
  )
}

/** Any other file without a picture: a plain page, so a report does not look like a certificate (D-095). */
export function PageGlyph() {
  return (
    <svg viewBox="0 0 120 84" className="h-auto w-3/4 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M36 4h34l16 16v56a4 4 0 0 1-4 4H36a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" className="fill-paper" />
      <path d="M70 4v16h16M43 36h32M43 48h32M43 60h20" />
    </svg>
  )
}

/** Thumbnail tile: the picture of certificate `id` when its stored file is an image, otherwise the drawn certificate; status mark in the corner. */
export function CertThumb({ id, mime, status, mark, className = '' }: { id?: string | null; mime?: string | null; status: CertStatus | null | undefined; mark?: DocMark; className?: string }) {
  const q = useQuery({
    queryKey: ['cert-file', id],
    queryFn: async () => {
      const r = await certificateUrl(id!)
      if (!r.ok) throw new Error(r.code)
      return r.data
    },
    enabled: Boolean(id && mime?.startsWith('image/')),
    retry: false, staleTime: 50 * 60_000, meta: { quiet: true }, // the link lasts an hour
  })
  return (
    <div className={`relative grid aspect-[4/3] place-items-center overflow-hidden rounded-md border border-field bg-surface-sunk ${className}`}>
      {q.data ? <Img src={q.data} alt="" width={400} height={300} className="size-full object-cover" /> : <CertGlyph />}
      <span className="absolute right-2 top-2"><DocMarkBadge mark={mark ?? markOf(status)} /></span>
    </div>
  )
}
