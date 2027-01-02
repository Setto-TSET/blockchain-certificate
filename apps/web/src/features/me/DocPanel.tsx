import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertTimeline } from '../../components/CertTimeline'
import type { DocMark } from '../../components/CertThumb'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { HashText } from '../../components/ui/HashText'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { deletePortfolioItem, setItemPublic, signedUrl, type PortfolioItem } from '../../services/portfolio'
import { useAuth } from '../auth/useAuth'
import { anchorOf, docDate, docKey, docMark, docSource, docStatus, docTitle, saveDoc, type Doc } from './docs'
import { DocPicture } from './Picture'
import { CertLinksDialog, CertShareDialog, ItemShareDialog } from './ShareDialogs'
import { formatBytes } from './skills'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'
const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const LOOK: Record<DocMark, { tone: string; Icon: typeof CheckIcon }> = {
  ok: { tone: 'text-seal', Icon: CheckIcon }, unknown: { tone: 'text-amber', Icon: ClockIcon }, revoked: { tone: 'text-void', Icon: CrossIcon },
}

/** Status as a mark and its words, never the colour alone. */
export function DocStatus({ doc }: { doc: Doc }) {
  const { tone, Icon } = LOOK[docMark(doc)]
  return <span className={`inline-flex items-start gap-1.5 font-medium ${tone}`}><Icon size={18} className="mt-1 shrink-0" />{docStatus(doc)}</span>
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="rounded-md border border-field">
      <summary className="min-h-12 cursor-pointer px-4 py-2.5 font-medium">{title}</summary>
      <div className="px-4 pb-4 pt-2">{children}</div>
    </details>
  )
}

/** The open document. `onDeleted`: it is gone, and so is its card. */
export function DocPanel({ doc, onClose, onDeleted }: { doc: Doc | null; onClose: () => void; onDeleted: () => void }) {
  return (
    <Dialog side open={doc !== null} title={doc ? docTitle(doc) : ''} onClose={onClose}>
      {doc && <Body key={docKey(doc)} doc={doc} onDeleted={onDeleted} />}
    </Dialog>
  )
}

function Body({ doc, onDeleted }: { doc: Doc; onDeleted: () => void }) {
  const qc = useQueryClient()
  const { profile } = useAuth()
  // One flag for each: they can run at the same time.
  const [saving, setSaving] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null) // what went wrong with this document belongs in its panel, not in a toast
  // The person may leave this document while a request runs: its answer must not touch the next one.
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const item = doc.kind === 'item' ? doc.item : null
  const anchor = anchorOf(doc)
  const cert = doc.kind === 'cert' ? doc.cert : null
  const record = doc.kind === 'item' ? doc.item.certificate : doc.cert
  const checkId = record?.status === 'verified' || record?.status === 'revoked' ? record.id : null // revoked: the check shows it
  // The shared folder shows every certificate on the blockchain, also the one made from an upload that is not shown (publicPortfolio.ts in apps/api).
  const stays = anchor !== null && profile?.visibility !== 'private'
  const staysId = useId()
  const canShare = item !== null || cert?.status === 'verified'
  const revoked = cert?.status === 'revoked'
  const canSave = anchor ? Boolean(anchor.ipfs_cid) : Boolean(cert?.ipfs_cid)
  // Once the person has left, this panel is gone: only a toast can still reach them.
  const fail = (code: string) => (live.current ? setError(code) : void notifyResult({ ok: false, code }, ''))
  const refresh = () => qc.invalidateQueries({ queryKey: ['portfolio'] })

  const save = async () => {
    setError(null)
    setSaving(true)
    const r = await saveDoc(doc)
    if (r.ok) notifyResult(r, 'ดาวน์โหลดแล้ว')
    else fail(r.code)
    setSaving(false)
  }
  const view = async (i: PortfolioItem) => {
    setError(null)
    // Open the tab at once so pop-up blockers allow it, then point it at a new signed link.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    const r = await signedUrl(i.file_url)
    if (r.ok && tab) tab.location.href = r.data
    else { tab?.close(); fail(r.ok ? 'internal_error' : r.code) }
  }
  const togglePublic = async (i: PortfolioItem) => {
    if (switching) return
    setError(null)
    setSwitching(true)
    const show = !i.is_public
    const mark = (is_public: boolean) => qc.setQueriesData<PortfolioItem[]>({ queryKey: ['portfolio'] }, (all) => all?.map((x) => (x.id === i.id ? { ...x, is_public } : x)))
    mark(show)
    const r = await setItemPublic(i.id, show)
    if (r.ok) notifyResult(r, show ? 'แสดงผลงานในแฟ้มที่แชร์แล้ว' : stays ? 'ซ่อนไฟล์ผลงานแล้ว เกียรติบัตรบนบล็อกเชนยังแสดงอยู่' : 'ซ่อนผลงานจากแฟ้มที่แชร์แล้ว')
    else { mark(!show); fail(r.code) }
    setSwitching(false)
    await refresh()
  }
  const remove = async (i: PortfolioItem) => {
    setError(null)
    setDeleting(true)
    const r = await deletePortfolioItem(i)
    setDeleting(false)
    setAsking(false)
    if (!r.ok) return fail(r.code)
    notifyResult(r, 'ลบผลงานแล้ว')
    if (live.current) onDeleted()
    await refresh()
  }

  const codes: [string, ReactNode][] = [
    ...(cert?.cert_uid ? [['Token ID', <HashText value={cert.cert_uid} label=" Token ID " />] as [string, ReactNode]] : []),
    ...(cert?.ipfs_cid ? [['ที่เก็บบน IPFS', <CidLink cid={cert.ipfs_cid} />] as [string, ReactNode]] : []),
    ...(item ? [['ขนาดไฟล์', formatBytes(item.size_bytes)] as [string, ReactNode]] : []),
    ...(item?.certificate ? [
      ['รหัสตรวจสอบ (SHA-256)', <HashText value={item.certificate.doc_hash} label="รหัสตรวจสอบ" />],
      ['ที่เก็บบน IPFS', item.certificate.ipfs_cid ? <CidLink cid={item.certificate.ipfs_cid} /> : 'กำลังเก็บไฟล์…'],
      ['Token ID', <HashText value={item.certificate.cert_uid} label=" Token ID " />],
      ['บันทึกบนบล็อกเชน', <span className="flex flex-wrap items-center gap-2">
        <CertStatusBadge status={item.certificate.status} />
        {item.certificate.tx_hash_issue && <a href={`${explorer}/tx/${item.certificate.tx_hash_issue}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">ดูธุรกรรม</a>}
      </span>],
    ] as [string, ReactNode][] : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      <DocPicture doc={doc} className="rounded-md border border-rule" />
      <div className="flex flex-col gap-1">
        {item && docMark(doc) === 'ok' ? <VerifiedStatus verified by={item.reviewed_by_label} at={item.reviewed_at} /> : <DocStatus doc={doc} />}
        {item?.review_status === 'rejected' && (item.reviewed_by_label || item.review_note) && (
          <p className="wrap-anywhere">{[item.reviewed_by_label && `ตรวจโดย ${item.reviewed_by_label}`, item.review_note && `เหตุผล: ${item.review_note}`].filter(Boolean).join(' · ')}</p>
        )}
        <p className="text-ink-soft">{docSource(doc)} · {thaiDate(docDate(doc))}</p>
        {cert && docMark(doc) === 'unknown' && <p>ระบบกำลังบันทึกเกียรติบัตรนี้ลงบล็อกเชน จะแชร์และตรวจสอบได้เมื่อบันทึกเสร็จ</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {canShare && <Button onClick={() => setSharing(true)}>แชร์</Button>}
        {revoked && <Button variant="secondary" onClick={() => setSharing(true)}>ลิงก์ที่สร้างไว้</Button>}
        {canSave && <Button variant="secondary" loading={saving} onClick={() => void save()}>{anchor ? 'ดาวน์โหลดไฟล์ที่ตรวจสอบได้' : 'ดาวน์โหลด'}</Button>}
        {item && <Button variant="secondary" onClick={() => void view(item)}>เปิดดู</Button>}
        {item && <Button variant="secondary" onClick={() => setAsking(true)}>ลบ</Button>}
        {checkId && <Link to={`/verify/${checkId}`} className="inline-flex min-h-12 items-center px-2 font-medium underline">ตรวจสอบเกียรติบัตร</Link>}
      </div>
      <FormError code={error} />
      {item && (
        <div>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" aria-describedby={stays ? staysId : undefined} className="size-5 accent-primary" checked={item.is_public} onChange={() => void togglePublic(item)} />
            <span>แสดงในแฟ้มที่แชร์</span>
          </label>
          {stays && <p id={staysId} className="text-ink-soft">เกียรติบัตรที่บันทึกบนบล็อกเชนจากไฟล์นี้ยังแสดงในแฟ้มที่แชร์ แม้ไม่ได้ติ๊ก</p>}
        </div>
      )}
      {cert && <Fold title="ลำดับเหตุการณ์"><CertTimeline cert={cert} heading={false} /></Fold>}
      {codes.length > 0 && (
        <Fold title="รายละเอียดทางเทคนิค">
          <dl className="flex flex-col gap-3">
            {codes.map(([name, value]) => <div key={name} className="min-w-0"><dt className="text-ink-soft">{name}</dt><dd className="min-w-0">{value}</dd></div>)}
          </dl>
        </Fold>
      )}

      <CertShareDialog owner cert={sharing && !revoked && !(item && !anchor) ? { id: anchor?.id ?? cert!.id, activity_name: docTitle(doc), item_id: item?.id } : null} onClose={() => setSharing(false)} />
      <CertLinksDialog cert={sharing && revoked ? { id: cert.id, activity_name: docTitle(doc) } : null} onClose={() => setSharing(false)} />
      <ItemShareDialog item={sharing && item && !anchor ? { id: item.id, title: item.title, cert_id: item.certificate?.id } : null} onClose={() => setSharing(false)} />
      <Dialog open={asking} title="ลบผลงาน" locked={deleting} onClose={() => setAsking(false)}>
        <p>ลบ <strong className="wrap-anywhere">{docTitle(doc)}</strong> แล้วจะกู้คืนไม่ได้</p>
        {anchor && <p>เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วจะยังอยู่ในแฟ้มและตรวจสอบได้</p>}
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" loading={deleting} onClick={() => { if (item) void remove(item) }}>ลบผลงาน</Button>
          <Button variant="secondary" disabled={deleting} onClick={() => setAsking(false)}>ยกเลิก</Button>
        </div>
      </Dialog>
    </div>
  )
}

const CidLink = ({ cid }: { cid: string }) =>
  <a href={`${gateway}/${cid}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-mono underline"><span className="truncate">{cid}</span></a>
