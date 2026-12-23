import { copyText } from '../../lib/clipboard'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertTimeline } from '../../components/CertTimeline'
import { CertThumb, DocMarkBadge, markOf, type DocMark } from '../../components/CertThumb'
import { FileTypeTiles, ICON } from '../../components/FileTypeTiles'
import { ShareBox } from '../../components/ShareBox'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { deletePortfolioItem, listPortfolio, listReceived, setItemPublic, signedUrl, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { createBundleShare } from '../../services/shares'
import { useAuth } from '../auth/useAuth'
import { CertShareDialog, ItemShareDialog } from './ShareDialogs'
import { formatBytes } from './skills'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'
import { DataTable } from '../../components/ui/DataTable'
import { HashText } from '../../components/ui/HashText'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'
const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const STATUS_TEXT: Record<DocMark, string> = { ok: 'ผ่านการยืนยัน', unknown: 'ไม่พบข้อมูลในระบบ', revoked: 'ถูกเพิกถอน' }
/** Uploaded files are reviewed by platform staff (D-046): pending "?", verified "✓", rejected "✕". */
const ITEM_TEXT: Record<DocMark, string> = { ok: 'ผ่านการตรวจสอบ', unknown: 'รอตรวจสอบยืนยัน', revoked: 'ไม่ผ่านการตรวจสอบ' }
const itemMark = (i: PortfolioItem): DocMark => (i.review_status === 'verified' ? 'ok' : i.review_status === 'rejected' ? 'revoked' : 'unknown')
const statusText = (d: Doc) => (d.kind === 'cert' ? STATUS_TEXT[markOf(d.cert.status)] : ITEM_TEXT[itemMark(d.item)])

/** One tile on the page: a certificate from an institution (on chain) or a file the student uploaded (not on chain → "?"). */
type Doc = { kind: 'cert'; cert: ReceivedCert } | { kind: 'item'; item: PortfolioItem }
const docKey = (d: Doc) => (d.kind === 'cert' ? `c:${d.cert.id}` : `i:${d.item.id}`)
const docTitle = (d: Doc) => (d.kind === 'cert' ? d.cert.activity_name : d.item.title)
const docMark = (d: Doc): DocMark => (d.kind === 'cert' ? markOf(d.cert.status) : itemMark(d.item))
const MAX_SHARE = 20 // share-link API limit
const canShare = (d: Doc) => d.kind === 'item' || shareableCert(d.cert)
const docDate = (d: Doc) => (d.kind === 'cert' ? d.cert.issued_at : d.item.created_at)
const docSource = (d: Doc) => (d.kind === 'cert' ? d.cert.institution_name : 'อัปโหลดเอง')
const shareableCert = (c: ReceivedCert) => c.status === 'verified' || c.status === 'revoked'

/** Save a file under its own name; cross-origin URLs that refuse fetch fall back to opening in a tab. */
async function download(url: string, name: string) {
  try {
    const blob = await (await fetch(url)).blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  } catch {
    window.open(url, '_blank', 'noopener')
  }
}
const extOf = (mime: string | null | undefined) => (mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'pdf')

/** /me/documents — book figs 30–34: every document with its status mark; open one for details; pick several to share or download. */
export function DocumentsPage() {
  const { session, profile } = useAuth()
  const uid = session?.user.id ?? ''
  const qc = useQueryClient()
  const certs = useQuery({ queryKey: ['received', uid], queryFn: () => listReceived(uid), enabled: Boolean(uid) })
  const items = useQuery({ queryKey: ['portfolio', uid], queryFn: () => listPortfolio(uid), enabled: Boolean(uid) })
  const [open, setOpen] = useState<Doc | null>(null)
  const staffZone = useLocation().pathname.startsWith('/admin')
  const [filter, setFilter] = useState<'' | DocMark>('')
  const [layout, setLayout] = useState<'cards' | 'table'>('cards')
  const [picking, setPicking] = useState(false)
  // One selection for the table and the share dialog.
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const pick = (next: Set<string>) => setPicked(new Set([...next].slice(0, MAX_SHARE)))
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [sharingItem, setSharingItem] = useState<{ id: string; title: string } | null>(null)
  const [sharingCert, setSharingCert] = useState<{ id: string; activity_name: string } | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['portfolio'] })
  const ownerName = `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim()

  const docs: Doc[] = [
    // A verified upload is shown once, as the upload (its on-chain record sits inside it — D-047).
    ...(certs.data ?? []).filter((c) => c.status !== 'failed' && !(items.data ?? []).some((i) => i.certificate?.id === c.id)).map((cert): Doc => ({ kind: 'cert', cert })),
    ...(items.data ?? []).map((item): Doc => ({ kind: 'item', item })),
  ]

  const shown = docs.filter((d) => !filter || docMark(d) === filter)
  const chosenCount = docs.filter((d) => canShare(d) && picked.has(docKey(d))).length
  const countOf = (f: typeof filter) => docs.filter((d) => !f || docMark(d) === f).length

  const openItem = async (item: PortfolioItem) => {
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed URL.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    const r = await signedUrl(item.file_url)
    if (r.ok && tab) tab.location.href = r.data
    else { tab?.close(); notifyResult(r.ok ? { ok: false, code: 'internal_error' } : r, '') }
  }
  const togglePublic = async (item: PortfolioItem) => {
    setBusy(item.id)
    const r = notifyResult(await setItemPublic(item.id, !item.is_public), item.is_public ? 'ซ่อนผลงานจากแฟ้มที่แชร์แล้ว' : 'แสดงผลงานในแฟ้มที่แชร์แล้ว')
    setBusy(null)
    if (r.ok) { setOpen(null); await refresh() }
  }
  const remove = async () => {
    if (!deleting) return
    setBusy(deleting.id)
    const r = notifyResult(await deletePortfolioItem(deleting), 'ลบผลงานแล้ว')
    setBusy(null)
    setDeleting(null)
    if (r.ok) await refresh()
  }
  const copy = (text: string, done: string) => void copyText(text).then((ok) => notifyResult(ok ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, done))

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={staffZone ? 'ไฟล์ของฉัน' : 'ตรวจสอบเอกสาร'} lead={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5"><DocMarkBadge mark="ok" size="sm" />ผ่านการยืนยันจากสถาบันบนบล็อกเชน</span>
            <span className="inline-flex items-center gap-1.5"><DocMarkBadge mark="unknown" size="sm" />ไฟล์ที่อัปโหลดเอง รอเจ้าหน้าที่ตรวจสอบ</span>
            <span className="inline-flex items-center gap-1.5"><DocMarkBadge mark="revoked" size="sm" />ถูกเพิกถอนหรือไม่ผ่านการตรวจสอบ</span>
          </span>
        }
        actions={<Button onClick={() => setPicking(true)} disabled={docs.length === 0}>แชร์</Button>} />
      {(certs.isPending || items.isPending) && <SkeletonCards framed aspect="aspect-[4/3]" gridClass="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] sm:gap-4" />}
      {(certs.isError || items.isError) && <FormError code="network_error" />}
      {certs.data && items.data && docs.length === 0 && (
        <EmptyState title="ยังไม่มีเอกสาร" action={<Link to="../upload" relative="path" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-medium text-on-primary">อัปโหลดไฟล์จากภายนอก</Link>}>
          เกียรติบัตรที่สถาบันอัปโหลดให้อีเมลของคุณจะแสดงที่นี่
        </EmptyState>
      )}
      {docs.length > 0 && (
        <>
          <FileTypeTiles label="ประเภทเอกสาร" value={filter} onChange={setFilter} tiles={[
            { id: '', label: 'เอกสารทั้งหมด', count: countOf(''), icon: ICON.all, tone: 'ink' },
            { id: 'ok', label: 'ผ่านการยืนยัน', count: countOf('ok'), icon: ICON.cert, tone: 'brand', note: 'จากสถาบันหรือเจ้าหน้าที่ตรวจแล้ว' },
            { id: 'unknown', label: 'รอตรวจสอบ', count: countOf('unknown'), icon: ICON.upload, tone: 'grey', note: 'ไฟล์ที่อัปโหลดเอง' },
            { id: 'revoked', label: 'ไม่ผ่าน / ถูกเพิกถอน', count: countOf('revoked'), icon: ICON.revoked, tone: 'paper' },
          ]} />
          <div role="group" aria-label="รูปแบบการแสดง" className="inline-flex gap-1 self-start rounded-md border border-field bg-paper p-1">
            {([['cards', 'การ์ด'], ['table', 'ตาราง']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={layout === v} onClick={() => setLayout(v)}
                className="min-h-11 rounded-[calc(var(--r-md)-4px)] px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:bg-primary aria-pressed:text-on-primary">{l}</button>
            ))}
          </div>
        </>
      )}
      {shown.length > 0 && layout === 'cards' && (
        <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] sm:gap-4">
          {shown.map((d) => (
            <li key={docKey(d)}>
              <button type="button" onClick={() => setOpen(d)} className="flex w-full flex-col gap-2 rounded-lg bg-paper p-3 text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                {d.kind === 'cert'
                  ? <CertThumb cid={d.cert.ipfs_cid} mime={d.cert.mime_type} status={d.cert.status} />
                  : <CertThumb cid={d.item.certificate?.ipfs_cid} mime={d.item.mime_type} status={null} mark={itemMark(d.item)} />}
                <span className="font-medium leading-snug">{docTitle(d)}</span>
                <span className="text-ink-soft">{d.kind === 'cert' ? d.cert.institution_name : 'อัปโหลดเอง'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {shown.length > 0 && layout === 'table' && (
        <>
        <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
          <p aria-live="polite">{chosenCount > 0 ? `เลือกแล้ว ${chosenCount} รายการ (ครั้งละไม่เกิน ${MAX_SHARE} รายการ)` : 'ติ๊กเลือกเอกสารเพื่อแชร์หรือดาวน์โหลดพร้อมกัน'}</p>
          {chosenCount > 0 && <>
            <Button onClick={() => setPicking(true)}>แชร์หรือดาวน์โหลดที่เลือก</Button>
            <button type="button" className="min-h-11 underline" onClick={() => pick(new Set())}>ล้างการเลือก</button>
          </>}
        </div>
        <DataTable caption="เอกสารของฉัน" rows={shown} rowKey={docKey} minWidth="50rem"
          select={{ picked, max: MAX_SHARE, onChange: pick, label: docTitle, disabled: (d) => !canShare(d) }} columns={[
          { head: 'เอกสาร', className: 'font-medium', cell: docTitle, sort: docTitle },
          { head: 'สถาบัน', cell: docSource, sort: docSource },
          { head: 'วันที่', className: 'whitespace-nowrap', cell: (d) => thaiDate(docDate(d)), sort: docDate },
          { head: 'สถานะเอกสาร', sort: statusText, cell: (d) => <span className="inline-flex items-center gap-2"><DocMarkBadge mark={docMark(d)} />{statusText(d)}</span> },
          { head: 'การทำรายการ', className: 'text-right', cell: (d) => <Button variant="secondary" className="min-h-11 px-4" onClick={() => setOpen(d)}>ดูรายละเอียด</Button> },
        ]} />
        </>
      )}
      {docs.length > 0 && shown.length === 0 && <EmptyState title="ไม่มีเอกสารในหมวดนี้" />}

      <Dialog open={open !== null} title={open ? docTitle(open) : ''} onClose={() => setOpen(null)}>
        {open && (
          <div className="flex flex-col gap-4">
            {open.kind === 'cert'
              ? <CertThumb cid={open.cert.ipfs_cid} mime={open.cert.mime_type} status={open.cert.status} />
              : <CertThumb cid={open.item.certificate?.ipfs_cid} mime={open.item.mime_type} status={null} mark={itemMark(open.item)} />}
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[9rem_1fr]">
              <dt className="font-medium">กิจกรรม</dt><dd>{docTitle(open)}</dd>
              <dt className="font-medium">ชื่อ-นามสกุล</dt><dd>{ownerName || '—'}</dd>
              <dt className="font-medium">สถาบันการศึกษา</dt><dd>{open.kind === 'cert' ? open.cert.institution_name : '—'}</dd>
              {open.kind === 'cert' && open.cert.cert_uid && (
                <>
                  <dt className="font-medium">Token ID</dt>
                  <dd className="min-w-0"><HashText value={open.cert.cert_uid} label=" Token ID " /></dd>
                </>
              )}
              <dt className="font-medium">สถานะเอกสาร</dt>
              <dd className="flex flex-col gap-1">
                {open.kind === 'item' && open.item.review_status === 'verified'
                  ? <VerifiedStatus verified by={open.item.reviewed_by_label} at={open.item.reviewed_at} />
                  : <span className="inline-flex items-center gap-2"><DocMarkBadge mark={docMark(open)} />{statusText(open)}</span>}
                {open.kind === 'item' && open.item.review_status === 'rejected' && (
                  <span className="text-ink-soft">{open.item.reviewed_by_label ? `ตรวจโดย ${open.item.reviewed_by_label}` : ''}{open.item.review_note ? ` · เหตุผล: ${open.item.review_note}` : ''}</span>
                )}
              </dd>
              <dt className="font-medium">วันที่</dt><dd>{thaiDate(open.kind === 'cert' ? open.cert.issued_at : open.item.created_at)}</dd>
              {open.kind === 'item' && <><dt className="font-medium">ขนาดไฟล์</dt><dd>{formatBytes(open.item.size_bytes)}</dd></>}
              {open.kind === 'item' && open.item.certificate && (
                <>
                  <dt className="font-medium">รหัสตรวจสอบ (SHA-256)</dt>
                  <dd className="min-w-0"><HashText value={open.item.certificate.doc_hash} label="รหัสตรวจสอบ" /></dd>
                  <dt className="font-medium">ที่เก็บบน IPFS</dt>
                  <dd className="min-w-0">{open.item.certificate.ipfs_cid
                    ? <a href={`${gateway}/${open.item.certificate.ipfs_cid}`} target="_blank" rel="noreferrer" className="block truncate font-mono text-sm underline">{open.item.certificate.ipfs_cid}</a>
                    : <span className="text-ink-soft">กำลังเก็บไฟล์…</span>}</dd>
                  <dt className="font-medium">Token ID</dt>
                  <dd className="min-w-0"><HashText value={open.item.certificate.cert_uid} label=" Token ID " /></dd>
                  <dt className="font-medium">บันทึกบนบล็อกเชน</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <CertStatusBadge status={open.item.certificate.status} />
                    {open.item.certificate.tx_hash_issue && <a href={`${explorer}/tx/${open.item.certificate.tx_hash_issue}`} target="_blank" rel="noreferrer" className="underline">ดูธุรกรรม</a>}
                  </dd>
                </>
              )}
            </dl>
            {open.kind === 'cert' && <CertTimeline cert={open.cert} />}
            {open.kind === 'item' && (
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="h-5 w-5" checked={open.item.is_public} disabled={busy === open.item.id} onChange={() => void togglePublic(open.item)} />
                <span>แสดงในแฟ้มที่แชร์</span>
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              {open.kind === 'cert' ? (
                <>
                  {open.cert.status === 'verified' && <Button onClick={() => { setSharingCert({ id: open.cert.id, activity_name: open.cert.activity_name }); setOpen(null) }}>แชร์</Button>}
                  <Button variant="secondary" onClick={() => copy(`${window.location.origin}/verify/${open.cert.id}`, 'คัดลอกลิงก์สำเร็จ')}>คัดลอกลิงก์</Button>
                  {open.cert.ipfs_cid && <Button variant="secondary" onClick={() => void download(`${gateway}/${open.cert.ipfs_cid}`, `${open.cert.activity_name}.${extOf(open.cert.mime_type)}`)}>ดาวน์โหลด {extOf(open.cert.mime_type).toUpperCase()}</Button>}
                  <Link to={`/verify/${open.cert.id}`} className="inline-flex min-h-12 items-center px-2 font-medium underline">ตรวจสอบบนบล็อกเชน</Link>
                </>
              ) : (
                <>
                  {open.item.certificate?.status === 'verified' ? (
                    <>
                      {/* On chain: share it as a certificate, and download the IPFS copy — the exact bytes the verify page accepts. */}
                      <Button onClick={() => { setSharingCert({ id: open.item.certificate!.id, activity_name: open.item.title }); setOpen(null) }}>แชร์</Button>
                      {open.item.certificate.ipfs_cid && <Button variant="secondary" onClick={() => void download(`${gateway}/${open.item.certificate!.ipfs_cid}`, `${open.item.title}.${extOf(open.item.mime_type)}`)}>ดาวน์โหลดไฟล์ที่ตรวจสอบได้</Button>}
                      <Link to={`/verify/${open.item.certificate.id}`} className="inline-flex min-h-12 items-center px-2 font-medium underline">ตรวจสอบบนบล็อกเชน</Link>
                    </>
                  ) : (
                    <Button onClick={() => { setSharingItem({ id: open.item.id, title: open.item.title }); setOpen(null) }}>แชร์</Button>
                  )}
                  <Button variant="secondary" onClick={() => void openItem(open.item)}>เปิดดู</Button>
                  <Button variant="secondary" onClick={() => { setDeleting(open.item); setOpen(null) }}>ลบ</Button>
                </>
              )}
              <Button variant="secondary" onClick={() => setOpen(null)}>ย้อนกลับ</Button>
            </div>
          </div>
        )}
      </Dialog>

      <PickShareDialog open={picking} docs={docs} picked={picked} onPick={pick} onClose={() => setPicking(false)} />
      <ItemShareDialog item={sharingItem} onClose={() => setSharingItem(null)} />
      <CertShareDialog owner cert={sharingCert} onClose={() => setSharingCert(null)} />
      <Dialog open={deleting !== null} title="ลบผลงาน" onClose={() => setDeleting(null)}>
        <p>ลบ <strong>{deleting?.title}</strong> แล้วจะกู้คืนไม่ได้</p>
        <div className="flex flex-wrap gap-3">
          <Button loading={busy === deleting?.id} onClick={() => void remove()}>ลบผลงาน</Button>
          <Button variant="secondary" onClick={() => setDeleting(null)}>ยกเลิก</Button>
        </div>
      </Dialog>
    </section>
  )
}

/** Book fig 31: pick files, see the count per kind, then Download or Share (one link + QR, preview = fig 32). */
function PickShareDialog({ open, docs, picked, onPick, onClose }: { open: boolean; docs: Doc[]; picked: Set<string>; onPick: (next: Set<string>) => void; onClose: () => void }) {
  const [days, setDays] = useState<7 | 30 | null>(7)
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const eligible = docs.filter(canShare)
  const chosen = eligible.filter((d) => picked.has(docKey(d)))
  const certCount = chosen.filter((d) => d.kind === 'cert').length
  const toggle = (k: string) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); onPick(n) }
  // A shared selection is finished; a cancelled one stays ticked in the table.
  const close = () => { if (link) onPick(new Set()); setLink(null); setError(null); onClose() }

  const share = async () => {
    if (chosen.length === 0) return setError('share_selection_required')
    setError(null)
    setBusy('share')
    const r = await createBundleShare(
      chosen.flatMap((d) => (d.kind === 'item' ? [d.item.id] : [])), chosen.flatMap((d) => (d.kind === 'cert' ? [d.cert.id] : [])), days)
    setBusy(null)
    if (!r.ok) return setError(r.code)
    setLink(r.data.url)
  }
  const downloadAll = async () => {
    if (chosen.length === 0) return setError('share_selection_required')
    setError(null)
    setBusy('download')
    notifyResult({ ok: true, data: undefined }, `เริ่มดาวน์โหลด ${chosen.length} ไฟล์`)
    for (const d of chosen) {
      if (d.kind === 'cert') { if (d.cert.ipfs_cid) await download(`${gateway}/${d.cert.ipfs_cid}`, `${d.cert.activity_name}.${extOf(d.cert.mime_type)}`) }
      else { const r = await signedUrl(d.item.file_url); if (r.ok) await download(r.data, `${d.item.title}.${extOf(d.item.mime_type)}`) }
    }
    setBusy(null)
  }

  return (
    <Dialog open={open} title="แชร์" onClose={close}>
      {link ? (
        <>
          <p className="text-ink-soft">ส่งลิงก์หรือคิวอาร์โค้ดนี้ให้ผู้อื่น เขาจะเห็นเอกสาร {chosen.length} รายการที่คุณเลือก ไม่ต้องมีบัญชี</p>
          <ShareBox url={link} title="เอกสารที่แชร์" />
          <div className="flex flex-wrap gap-2">
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">ดูตัวอย่างที่ผู้อื่นจะเห็น</a>
            <Button variant="secondary" onClick={close}>ปิด</Button>
          </div>
        </>
      ) : (
        <>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">เลือกไฟล์ที่จะแชร์</legend>
            <ul className="grid grid-cols-1 max-h-64 gap-1 overflow-y-auto sm:grid-cols-2">
              {eligible.map((d) => (
                <li key={docKey(d)}>
                  <label className="flex min-h-11 items-center gap-3">
                    <input type="checkbox" className="size-5 accent-ink" checked={picked.has(docKey(d))} onChange={() => toggle(docKey(d))} />
                    <span className="min-w-0 truncate">{docTitle(d)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div aria-live="polite" className="rounded-md bg-paper p-4">
            <p className="font-medium">จำนวนการเลือก</p>
            <p>เกียรติบัตร {certCount} รายการ · ผลงาน/CV {chosen.length - certCount} รายการ</p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium">ลิงก์ใช้ได้</span>
            <select className="min-h-12 rounded-md border border-field bg-paper px-4 text-base" value={days ?? ''} onChange={(e) => setDays(e.target.value === '' ? null : (Number(e.target.value) as 7 | 30))}>
              <option value="7">7 วัน</option><option value="30">30 วัน</option><option value="">ไม่มีวันหมดอายุ</option>
            </select>
          </label>
          <FormError code={error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={busy === 'share'} onClick={() => void share()}>แชร์</Button>
            <Button variant="secondary" loading={busy === 'download'} onClick={() => void downloadAll()}>ดาวน์โหลด</Button>
            <Button variant="secondary" onClick={close}>ย้อนกลับ</Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
