import { useEffect, useRef } from 'react'
import { StatusSeal } from '../../components/StatusSeal'
import { shortValue, thaiDate } from '../../lib/format'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'
import { prefersReducedMotion } from '../../lib/motion'
import type { VerifyResult } from '../../services/verify'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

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
      <div className="flex flex-wrap gap-3 p-6 print:hidden md:px-10">
        {/* D-038: the file kept on IPFS is the exact original, so it verifies again after download. */}
        {c?.ipfs_cid && (
          <a href={`${gateway}/${c.ipfs_cid}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-medium text-on-dark transition-colors duration-150 hover:bg-ink-soft">
            ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)
          </a>
        )}
        <button type="button" onClick={() => window.print()} className="inline-flex min-h-12 items-center rounded-md border border-ink px-6 font-medium transition-colors duration-150 hover:bg-surface">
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
  const tx = c?.tx_hash_revoke ?? c?.tx_hash_issue
  return (
    <>
      {c && (
        <dl className="grid grid-cols-1 gap-x-10 gap-y-5 border-t border-ink p-6 sm:grid-cols-2 md:px-10">
          <Fact label="ชื่อกิจกรรม/หลักสูตร" value={c.activity_name} />
          <Fact label="ผู้รับ" value={c.recipient_name} />
          <Fact label="สถาบันผู้ออก" value={c.institution.name} />
          <Fact label="ผู้ออกเกียรติบัตร" value={c.issued_by_name} />
          <Fact label="วันที่ออก" value={thaiDate(c.issued_at ?? result.chain?.issued_at)} />
          <Fact label="มีผลถึง" value={c.expires_at ? thaiDate(c.expires_at) : null} />
        </dl>
      )}
      {result.chain && !c && (
        <p className="border-t border-ink p-6 text-ink-soft md:px-10">
          พบบันทึกบนบล็อกเชน วันที่ {thaiDate(result.chain.issued_at)} แต่ไม่พบรายละเอียดเกียรติบัตรที่ตรงกันในระบบ
        </p>
      )}

      {result.chain && (
        <details className="on-dark group bg-ink text-on-dark">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-6 font-medium md:px-10 [&::-webkit-details-marker]:hidden">
            รายละเอียดทางเทคนิค
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-brand text-ink transition-transform duration-200 group-open:rotate-45">
              <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M7 2v10M2 7h10" /></svg>
            </span>
          </summary>
          <p className="px-6 pb-4 text-on-dark/80 md:px-10">ไม่ต้องเชื่อระบบนี้ก็ได้ กดลิงก์ด้านล่างเพื่อดูบันทึกเดียวกันบน Etherscan และไฟล์ต้นฉบับบน IPFS ได้เอง</p>
          <dl className="grid gap-4 px-6 pb-8 font-mono text-sm md:px-10">
            {tx && (
              <div>
                <dt className="font-sans text-on-dark/70">รายการบันทึกบนบล็อกเชน (tx hash)</dt>
                <dd><a href={`${explorer}/tx/${tx}`} target="_blank" rel="noreferrer" className="text-brand underline">{shortValue(tx, 10, 8)}</a></dd>
              </div>
            )}
            {result.certificate?.ipfs_cid && (
              <div>
                <dt className="font-sans text-on-dark/70">ที่จัดเก็บไฟล์แบบกระจาย (IPFS CID)</dt>
                <dd><a href={`${gateway}/${result.certificate.ipfs_cid}`} target="_blank" rel="noreferrer" className="break-all text-brand underline">{result.certificate.ipfs_cid}</a></dd>
              </div>
            )}
            <div>
              <dt className="font-sans text-on-dark/70">กระเป๋าดิจิทัลของสถาบัน (issuer)</dt>
              <dd className="break-all">{result.chain.issuer}</dd>
            </div>
            {result.chain.contract_address && (
              <div>
                <dt className="font-sans text-on-dark/70">โปรแกรมบนบล็อกเชน (contract)</dt>
                <dd><a href={`${explorer}/address/${result.chain.contract_address}`} target="_blank" rel="noreferrer" className="break-all text-brand underline">{result.chain.contract_address}</a></dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </>
  )
}
