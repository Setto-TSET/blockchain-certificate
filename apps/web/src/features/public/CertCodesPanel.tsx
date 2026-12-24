import type { ReactNode } from 'react'
import { shortValue } from '../../lib/format'
import type { CertCodes } from '../../services/shares'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

function Row({ label, value, href }: { label: string; value: string | null; href?: string }) {
  if (!value) return null
  const text: ReactNode = href ? <a href={href} target="_blank" rel="noreferrer" title={value} className="text-mint underline">{shortValue(value, 10, 8)}</a> : value
  return (
    <div>
      <dt className="font-sans text-on-dark/70">{label}</dt>
      <dd className="break-all">{text}</dd>
    </div>
  )
}

/** The certificate's codes, for whoever holds the owner's share link (D-081). /verify never shows them. */
export function CertCodesPanel({ id, codes: k }: { id: string; codes: CertCodes }) {
  return (
    <details className="on-dark group overflow-hidden rounded-md border border-rule bg-deep text-on-dark">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium [&::-webkit-details-marker]:hidden">
        รายละเอียดทางเทคนิค
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-ink transition-transform duration-200 group-open:rotate-45">
          <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M7 2v10M2 7h10" /></svg>
        </span>
      </summary>
      <dl className="grid gap-3 px-4 pb-4 font-mono text-sm">
        <Row label="รหัสตรวจสอบเกียรติบัตร" value={id} />
        <Row label="รายการบันทึกบนบล็อกเชน (tx hash)" value={k.tx_hash_issue} href={`${explorer}/tx/${k.tx_hash_issue}`} />
        <Row label="รายการเพิกถอนบนบล็อกเชน (tx hash)" value={k.tx_hash_revoke} href={`${explorer}/tx/${k.tx_hash_revoke}`} />
        <Row label="กระเป๋าดิจิทัลของสถาบัน (issuer)" value={k.issuer_wallet} href={`${explorer}/address/${k.issuer_wallet}`} />
        <Row label="โปรแกรมบนบล็อกเชน (contract)" value={k.contract_address} href={`${explorer}/address/${k.contract_address}`} />
        <Row label="ที่จัดเก็บไฟล์แบบกระจาย (IPFS CID)" value={k.ipfs_cid} href={`${gateway}/${k.ipfs_cid}`} />
      </dl>
    </details>
  )
}
