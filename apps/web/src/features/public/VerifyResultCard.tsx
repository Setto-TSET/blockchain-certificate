import { StatusSeal } from '../../components/StatusSeal'
import { shortValue, thaiDate } from '../../lib/format'
import { SEAL_STATUS } from '../../lib/labels'
import type { VerifyResult } from '../../services/verify'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

/** One verify outcome (GLOSSARY §2). The status comes from the chain; facts come from the matching DB copy. */
export function VerifyResultCard({ result, headingId = 'verify-result' }: { result: VerifyResult; headingId?: string }) {
  const s = SEAL_STATUS[result.status]
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 rounded-lg border border-rule bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center gap-5" aria-live="polite">
        <StatusSeal key={result.status} status={result.status} size={112} />
        <div>
          <h2 id={headingId} className="font-display text-2xl">{s.label}</h2>
          <p className="text-ink-soft">{s.detail}</p>
        </div>
      </div>
      <CertificateFacts result={result} />
    </section>
  )
}

/** What the chain and the matching DB row say about a certificate: shared by the original-file card and copies (D-035). */
export function CertificateFacts({ result }: { result: VerifyResult }) {
  const c = result.certificate
  const tx = c?.tx_hash_revoke ?? c?.tx_hash_issue
  return (
    <>
      {c && (
        <dl className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-2">
          <Fact label="ชื่อกิจกรรม/หลักสูตร" value={c.activity_name} />
          <Fact label="ผู้รับ" value={c.recipient_name} />
          <Fact label="สถาบันผู้ออก" value={c.institution.name} />
          <Fact label="ผู้ออกใบรับรอง" value={c.issued_by_name} />
          <Fact label="วันที่ออก" value={thaiDate(c.issued_at ?? result.chain?.issued_at)} />
          <Fact label="มีผลถึง" value={c.expires_at ? thaiDate(c.expires_at) : null} />
        </dl>
      )}
      {result.chain && !c && (
        <p className="border-t border-rule pt-4 text-ink-soft">
          พบบันทึกบนบล็อกเชน วันที่ {thaiDate(result.chain.issued_at)} แต่ไม่พบรายละเอียดใบรับรองที่ตรงกันในระบบ
        </p>
      )}

      {result.chain && (
        <details className="rounded-md bg-surface-sunk p-4">
          <summary className="min-h-11 cursor-pointer font-medium">รายละเอียดทางเทคนิค</summary>
          <dl className="mt-3 grid gap-3 font-mono text-sm">
            {tx && (
              <div>
                <dt className="font-sans text-ink-soft">รายการบันทึกบนบล็อกเชน (tx hash)</dt>
                <dd><a href={`${explorer}/tx/${tx}`} target="_blank" rel="noreferrer" className="underline">{shortValue(tx, 10, 8)}</a></dd>
              </div>
            )}
            {result.certificate?.ipfs_cid && (
              <div>
                <dt className="font-sans text-ink-soft">ที่จัดเก็บไฟล์แบบกระจาย (IPFS CID)</dt>
                <dd><a href={`${gateway}/${result.certificate.ipfs_cid}`} target="_blank" rel="noreferrer" className="break-all underline">{result.certificate.ipfs_cid}</a></dd>
              </div>
            )}
            <div>
              <dt className="font-sans text-ink-soft">กระเป๋าดิจิทัลของสถาบัน (issuer)</dt>
              <dd className="break-all">{result.chain.issuer}</dd>
            </div>
            {result.chain.contract_address && (
              <div>
                <dt className="font-sans text-ink-soft">โปรแกรมบนบล็อกเชน (contract)</dt>
                <dd><a href={`${explorer}/address/${result.chain.contract_address}`} target="_blank" rel="noreferrer" className="break-all underline">{result.chain.contract_address}</a></dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </>
  )
}
