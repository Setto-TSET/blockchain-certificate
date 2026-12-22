import { StatusSeal } from '../../../components/StatusSeal'
import { COPY_LEVEL, SEAL_STATUS, type CopyLevel } from '../../../lib/labels'
import { CertificateFacts, VerifyResultCard } from '../VerifyResultCard'
import { GRID } from './image'
import type { Outcome } from './pipeline'

const REASON: Record<NonNullable<Outcome['reason']>, string> = {
  original_unavailable: 'ดึงไฟล์ต้นฉบับจากที่จัดเก็บไฟล์แบบกระจาย (IPFS) ไม่ได้ในขณะนี้ ลองใหม่อีกครั้งภายหลัง',
  original_mismatch: 'ไฟล์ต้นฉบับที่ได้รับไม่ตรงกับบันทึกบนบล็อกเชน ระบบจึงไม่ใช้เทียบ',
  not_aligned: 'ระบบหาตำแหน่ง QR บนรูปไม่เจอ จึงวางรูปให้ตรงกับต้นฉบับไม่ได้ ลองถ่ายรูปใหม่ให้ตรงและเห็นทั้งใบ',
}

const pct = (x: number) => `${Math.round(x * 100)}%`

/** Original and copy side by side; tiles that differ are outlined on the copy (DESIGN_SYSTEM: shape + text, not colour alone). */
function CompareView({ o }: { o: Outcome }) {
  if (!o.preview || !o.image) return null
  const differs = o.image.tiles.filter((t) => t.differs)
  const badFields = o.image.regions.filter((r) => !r.ok)
  return (
    <div className="flex flex-col gap-4 border-t border-rule pt-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <figure className="flex flex-col gap-2">
          <img src={o.preview.original} alt="เกียรติบัตรต้นฉบับที่บันทึกบนบล็อกเชน" className="w-full rounded-md border border-rule" />
          <figcaption className="text-sm text-ink-soft">ต้นฉบับ</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <div className="relative">
            <img src={o.preview.copy} alt="ไฟล์ที่ตรวจสอบ วางให้ตรงกับต้นฉบับ" className="w-full rounded-md border border-rule" />
            {differs.map((t) => (
              <span
                key={`${t.col}-${t.row}`}
                aria-hidden="true"
                className="absolute border-2 border-dashed border-void"
                style={{ left: `${(t.col / GRID.cols) * 100}%`, top: `${(t.row / GRID.rows) * 100}%`, width: `${100 / GRID.cols}%`, height: `${100 / GRID.rows}%` }}
              />
            ))}
          </div>
          <figcaption className="text-sm text-ink-soft">ไฟล์ที่ตรวจสอบ (กรอบเส้นประ = จุดที่ต่างจากต้นฉบับ {differs.length} จุด)</figcaption>
        </figure>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-ink-soft">ส่วนที่พิมพ์ไว้ตรงกับต้นฉบับ</dt>
          <dd className="font-semibold">{pct(o.image.score)}</dd>
        </div>
        {o.text && (
          <div>
            <dt className="text-sm text-ink-soft">ข้อความในไฟล์</dt>
            <dd className="font-semibold">{o.text.equal ? 'ตรงกับต้นฉบับทุกตัวอักษร' : 'ไม่ตรงกับต้นฉบับ'}</dd>
          </div>
        )}
      </dl>
      {badFields.length > 0 && (
        <p className="rounded-md bg-surface-sunk p-4">
          <strong>ข้อมูลที่ต่างจากต้นฉบับ:</strong> {badFields.map((r) => r.name).join(', ')}
        </p>
      )}
      {o.text && o.text.missing.length > 0 && (
        <details className="rounded-md bg-surface-sunk p-4">
          <summary className="min-h-11 cursor-pointer font-medium">ข้อความของต้นฉบับที่ไม่พบในไฟล์นี้</summary>
          <ul className="mt-2 list-disc pl-6">
            {o.text.missing.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

/** One checked file. The original file keeps the usual card; a copy gets its level and never the ✅ seal (D-035). */
export function CopyResult({ o, headingId }: { o: Outcome; headingId: string }) {
  if (o.level === 'original' && o.chain) return <VerifyResultCard result={o.chain} headingId={headingId} />
  if (o.level === 'not_found' || !o.chain) return <VerifyResultCard result={{ status: 'unverified', chain: null, certificate: null }} headingId={headingId} />
  const level = COPY_LEVEL[o.level as CopyLevel]
  // The chain still decides: a revoked or expired certificate shows its seal however close the copy is.
  const chainBad = o.chain.status === 'revoked' || o.chain.status === 'expired'
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 rounded-lg border border-rule bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center gap-5" aria-live="polite">
        {chainBad && <StatusSeal key={o.chain.status} status={o.chain.status} size={112} />}
        <div className="flex flex-col gap-1">
          {chainBad && <p className="font-display text-2xl">{SEAL_STATUS[o.chain.status].label}</p>}
          <h2 id={headingId} className={`${chainBad ? 'text-lg font-semibold' : 'font-display text-2xl'} ${o.level === 'mismatch' ? 'text-void' : ''}`}>
            {o.level === 'mismatch' && <span aria-hidden="true">⚠ </span>}
            {level.label}
            {o.level === 'similar' && o.image ? ` ${pct(o.image.score)}` : ''}
          </h2>
          <p className="max-w-[60ch] text-ink-soft">{level.detail}</p>
          {o.level === 'no_compare' && o.reason && <p className="max-w-[60ch] text-ink-soft">{REASON[o.reason]}</p>}
        </div>
      </div>
      <CompareView o={o} />
      <CertificateFacts result={o.chain} />
    </section>
  )
}
