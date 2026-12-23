import { useEffect, useRef } from 'react'
import { StatusSeal } from '../../components/StatusSeal'
import { thaiDate } from '../../lib/format'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { prefersReducedMotion } from '../../lib/motion'
import type { VerifyResult } from '../../services/verify'
import { CertPreview } from './CertPreview'

/** Large status heading in the status colour (all four pass 3:1 for large text on white). */
const HEAD_TONE: Record<SealStatus, string> = {
  verified: 'text-seal',
  revoked: 'text-void',
  expired: 'text-amber',
  unverified: 'text-ink-soft',
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="text-lg font-medium">{value}</dd>
    </div>
  )
}

/** One verify outcome (GLOSSARY §2). The status comes from the chain; facts come from the matching DB copy. */
export function VerifyResultCard({ result, headingId = 'verify-result' }: { result: VerifyResult; headingId?: string }) {
  const s = SEAL_STATUS[result.status]
  const c = result.certificate
  const ref = useRef<HTMLElement>(null)
  // Bring the answer into view (the form sits above it on /verify).
  useEffect(() => {
    ref.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' })
  }, [result])
  return (
    <section ref={ref} aria-labelledby={headingId} className="animate-enter scroll-mt-6 overflow-hidden rounded-lg bg-paper shadow-card">
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center md:p-10" aria-live="polite">
        <StatusSeal key={result.status} status={result.status} size={140} />
        <div className="flex flex-col gap-1">
          <h2 id={headingId} className={`text-[2.25rem] md:text-[2.75rem] ${HEAD_TONE[result.status]}`}>{s.label}</h2>
          <p className="text-lg">{s.detail}</p>
        </div>
      </div>
      <CertificateFacts result={result} />
      {/* D-080/D-081: the original file and its codes are only given out through the owner's share link (/s/:token). */}
      <div className="flex flex-col items-start gap-4 p-6 print:hidden md:px-10">
        {c && <p className="text-ink-soft">ถ้าต้องการไฟล์ต้นฉบับหรือรหัสบนบล็อกเชน ให้ขอลิงก์แชร์จากเจ้าของเกียรติบัตร</p>}
        <button type="button" onClick={() => window.print()} className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">
          พิมพ์ผลการตรวจสอบ
        </button>
      </div>
    </section>
  )
}

/** Same frame as the result while a /verify/:id link is checked, so the seal lands where the placeholder was. */
export function VerifySkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังตรวจสอบ" className="skeleton overflow-hidden rounded-lg bg-paper shadow-card">
      <div aria-hidden="true" className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center md:p-10">
        <div className="skel-block size-[140px] shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-3">
          <div className="skel-block h-11 w-56 max-w-full rounded-sm" />
          <div className="skel-block h-5 w-80 max-w-full rounded-sm" />
        </div>
      </div>
    </div>
  )
}

/** What the chain and the matching DB row say about a certificate: shared by the original-file card and copies (D-035). */
export function CertificateFacts({ result }: { result: VerifyResult }) {
  const c = result.certificate
  return (
    <>
      {c && (
        <dl className="grid grid-cols-1 gap-x-10 gap-y-5 border-t border-rule p-6 sm:grid-cols-2 md:px-10">
          <Fact label="ชื่อกิจกรรม/หลักสูตร" value={c.activity_name} />
          <Fact label="ผู้รับ" value={c.recipient_name} />
          <Fact label="สถาบันผู้ออก" value={c.institution.name} />
          <Fact label="ผู้ออกเกียรติบัตร" value={c.issued_by_name} />
          <Fact label="วันที่ออก" value={thaiDate(c.issued_at ?? result.chain?.issued_at)} />
          <Fact label="มีผลถึง" value={c.expires_at ? thaiDate(c.expires_at) : null} />
        </dl>
      )}
      {result.chain && !c && (
        <p className="border-t border-rule p-6 text-ink-soft md:px-10">
          พบบันทึกบนบล็อกเชน วันที่ {thaiDate(result.chain.issued_at)} แต่ไม่พบรายละเอียดเกียรติบัตรที่ตรงกันในระบบ
        </p>
      )}

      {c?.ipfs_cid && c.recipient_name && result.chain && <CertPreview cid={c.ipfs_cid} docHash={result.chain.doc_hash} name={c.activity_name} />}
    </>
  )
}
