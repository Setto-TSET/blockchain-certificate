import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ShareBox } from '../../components/ShareBox'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import type { Profile } from '../auth/session'
import { createBundleShare, createShareLink, listCertShareLinks, listShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'
import { docKey, docTitle, type Doc } from './docs'
import { saveWithNewLink } from './shareSlug'

const EXPIRY: { v: 7 | 30 | null; label: string }[] = [{ v: 7, label: '7 วัน' }, { v: 30, label: '30 วัน' }, { v: null, label: 'ไม่หมดอายุ' }]
const selectClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'

function ExpirySelect({ days, onChange }: { days: 7 | 30 | null; onChange: (days: 7 | 30 | null) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-medium">ลิงก์ใช้ได้นาน</span>
      <select className={selectClass} value={days ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : (Number(e.target.value) as 7 | 30))}>
        {EXPIRY.map((x) => <option key={x.label} value={x.v ?? ''}>{x.label}</option>)}
      </select>
    </label>
  )
}

function linkState(l: ShareLink): { label: string; live: boolean } {
  if (l.revoked_at) return { label: 'ยกเลิกแล้ว', live: false }
  if (l.expires_at && new Date(l.expires_at) <= new Date()) return { label: 'หมดอายุแล้ว', live: false }
  return { label: l.expires_at ? `ใช้ได้ถึง ${thaiDate(l.expires_at)}` : 'ไม่หมดอายุ', live: true }
}

/** Links of a file and of the certificate made from it: both open the same document, so both must be there to cancel. */
const linksOf = async (itemId?: string, certId?: string) =>
  (await Promise.all([itemId ? listShareLinks(itemId) : [], certId ? listCertShareLinks(certId) : []])).flat()

/** Make, show and revoke the /s/<token> links of one document. Without `make`, only the last two. */
function LinkMaker({ linksKey, title, load, make }: {
  linksKey: string; title: string; load: () => Promise<ShareLink[]>; make?: (days: 7 | 30 | null) => ReturnType<typeof createShareLink>
}) {
  const qc = useQueryClient()
  const [days, setDays] = useState<7 | 30 | null>(7)
  const [made, setMade] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const links = useQuery({ queryKey: ['share-links', linksKey], queryFn: load })

  const create = async () => {
    if (!make) return
    setBusy(true)
    setError(null)
    const r = await make(days)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setMade(r.data.url)
    await qc.invalidateQueries({ queryKey: ['share-links', linksKey] })
  }
  const revoke = async (l: ShareLink) => {
    setError(null)
    const r = await revokeShareLink(l.id)
    if (!r.ok) return setError(r.code) // in the dialog, where it can be tried again: an error toast would lie over its buttons
    notifyResult(r, 'ยกเลิกลิงก์แล้ว คนที่มีลิงก์นี้จะเปิดไฟล์ไม่ได้อีก')
    if (made === l.url) setMade(null)
    await qc.invalidateQueries({ queryKey: ['share-links', linksKey] })
  }

  return (
    <>
      {made ? (
        <ShareBox url={made} title={title} />
      ) : make && (
        <div className="flex flex-wrap items-end gap-3">
          <ExpirySelect days={days} onChange={setDays} />
          <Button loading={busy} onClick={() => void create()}>สร้างลิงก์แชร์</Button>
        </div>
      )}
      <FormError code={error ?? (links.isError ? 'network_error' : null)} />
      {!make && links.isPending && <p role="status">กำลังโหลด…</p>}
      {!make && links.data?.length === 0 && <p>ไม่มีลิงก์แชร์ของเอกสารนี้</p>}

      {links.data && links.data.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-medium">ลิงก์ที่สร้างไว้</p>
          <ul className="flex flex-col">
            {links.data.map((l) => {
              const st = linkState(l)
              return (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-3 last:border-b">
                  <span className="flex flex-col">
                    <span className={st.live ? 'font-medium' : 'text-ink-soft line-through'}>{st.label}</span>
                    <span className="text-ink-soft">เปิดดูแล้ว {l.view_count} ครั้ง · สร้างเมื่อ {thaiDate(l.created_at)}</span>
                  </span>
                  {st.live && (
                    <span className="flex gap-2">
                      <Button variant="secondary" onClick={() => setMade(l.url)}>แสดงลิงก์</Button>
                      <Button variant="secondary" onClick={() => void revoke(l)}>ยกเลิกลิงก์</Button>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}

/** D-041: share one portfolio file with its own link (works even when the portfolio is private). */
export function ItemShareDialog({ item, onClose }: { item: { id: string; title: string; cert_id?: string } | null; onClose: () => void }) {
  return (
    <Dialog open={item !== null} title={`แชร์ “${item?.title ?? ''}”`} onClose={onClose}>
      <p className="text-ink-soft">คนที่มีลิงก์เปิดดูไฟล์นี้ได้ชิ้นเดียว แม้แฟ้มสะสมผลงานจะตั้งเป็นเฉพาะฉัน ยกเลิกลิงก์ได้ทุกเมื่อ</p>
      {item && <LinkMaker key={item.id} linksKey={item.id} title={item.title} load={() => linksOf(item.id, item.cert_id)} make={(days) => createShareLink(item.id, days)} />}
      <Button variant="secondary" onClick={onClose} className="self-start">ปิด</Button>
    </Dialog>
  )
}

/** `item_id`: the uploaded file this certificate was made from. */
type SharedCert = { id: string; activity_name: string; item_id?: string }

/**
 * Share a certificate. The verify link shows the result only. The original file goes out only through a link the
 * owner makes, which can expire and be revoked (D-080); institution staff (no `owner`) get the verify link alone.
 */
export function CertShareDialog({ cert, owner = false, onClose }: { cert: SharedCert | null; owner?: boolean; onClose: () => void }) {
  return (
    <Dialog open={cert !== null} title={`แชร์เกียรติบัตร “${cert?.activity_name ?? ''}”`} onClose={onClose}>
      {cert && <CertShare key={cert.id} cert={cert} owner={owner} />}
      <Button variant="secondary" onClick={onClose} className="self-start">ปิด</Button>
    </Dialog>
  )
}

/** A revoked certificate is not shared any more, but the links made before still open the file until they are cancelled. */
export function CertLinksDialog({ cert, onClose }: { cert: SharedCert | null; onClose: () => void }) {
  return (
    <Dialog open={cert !== null} title={`ลิงก์ที่สร้างไว้ “${cert?.activity_name ?? ''}”`} onClose={onClose}>
      <p className="text-ink-soft">เกียรติบัตรนี้ถูกเพิกถอนแล้ว จึงสร้างลิงก์ใหม่ไม่ได้ ลิงก์เดิมยังเปิดดูและดาวน์โหลดไฟล์ได้จนกว่าจะหมดอายุหรือถูกยกเลิก</p>
      {cert && <LinkMaker key={cert.id} linksKey={cert.id} title={cert.activity_name} load={() => linksOf(undefined, cert.id)} />}
      <Button variant="secondary" onClick={onClose} className="self-start">ปิด</Button>
    </Dialog>
  )
}

function CertShare({ cert, owner }: { cert: SharedCert; owner: boolean }) {
  const [withFile, setWithFile] = useState(owner)
  return (
    <>
      {owner && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">คนที่ได้ลิงก์ทำอะไรได้</legend>
          {([[true, 'ดูผลตรวจสอบและดาวน์โหลดไฟล์ต้นฉบับ'], [false, 'ดูผลตรวจสอบอย่างเดียว']] as const).map(([v, l]) => (
            <label key={l} className="flex min-h-11 items-center gap-3">
              <input type="radio" name="cert-share" className="h-5 w-5 shrink-0" checked={withFile === v} onChange={() => setWithFile(v)} />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
      )}
      {withFile ? (
        <LinkMaker linksKey={cert.id} title={cert.activity_name} load={() => linksOf(cert.item_id, cert.id)} make={(days) => createBundleShare([], [cert.id], days)} />
      ) : (
        <>
          <p className="text-ink-soft">คนที่เปิดลิงก์หรือสแกนคิวอาร์โค้ดจะเห็นผลการตรวจสอบจากบล็อกเชน แต่ดาวน์โหลดไฟล์ไม่ได้ ไม่ต้องมีบัญชี</p>
          <ShareBox url={`${window.location.origin}/verify/${cert.id}`} title={cert.activity_name} />
        </>
      )}
    </>
  )
}

/** Book fig 31: one link for several documents. A failed try keeps the selection; `onClose(true)` once there is a link. */
export function BundleShareDialog({ open, docs, onClose }: { open: boolean; docs: Doc[]; onClose: (shared: boolean) => void }) {
  const [days, setDays] = useState<7 | 30 | null>(7)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const close = () => { onClose(link !== null); setLink(null); setError(null) }
  const create = async () => {
    setError(null)
    setBusy(true)
    const r = await createBundleShare(docs.flatMap((d) => (d.kind === 'item' ? [d.item.id] : [])), docs.flatMap((d) => (d.kind === 'cert' ? [d.cert.id] : [])), days)
    setBusy(false)
    if (r.ok) setLink(r.data.url)
    else setError(r.code)
  }
  return (
    <Dialog open={open} locked={busy} title={`แชร์ ${docs.length} รายการ`} onClose={close}>
      <ul aria-label="เอกสารที่จะแชร์" className="flex max-h-48 list-disc flex-col gap-1 overflow-y-auto pl-5">
        {docs.map((d) => <li key={docKey(d)} className="wrap-anywhere">{docTitle(d)}</li>)}
      </ul>
      {link ? (
        <>
          <p className="text-ink-soft">คนที่มีลิงก์เห็นเฉพาะเอกสารเหล่านี้ และดาวน์โหลดได้ ไม่ต้องมีบัญชี</p>
          <ShareBox url={link} title="เอกสารที่แชร์" />
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center self-start font-medium underline">ดูตัวอย่างที่ผู้อื่นจะเห็น</a>
        </>
      ) : (
        <>
          <ExpirySelect days={days} onChange={setDays} />
          <FormError code={error} />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {!link && <Button loading={busy} onClick={() => void create()}>สร้างลิงก์แชร์</Button>}
        <Button variant="secondary" disabled={busy} onClick={close}>{link ? 'ปิด' : 'ยกเลิก'}</Button>
      </div>
    </Dialog>
  )
}

/** The address of the whole folder, when its owner lets others open it. */
export const folderLink = (p: Profile) => (p.visibility !== 'private' && p.share_slug ? `${window.location.origin}/p/${p.share_slug}` : null)

/** Share the whole folder. The level is never changed here: a private folder only points to the setting.
 *  A new account may be opened by link but has no link yet (0001 default): it is made when its owner asks for it. */
export function FolderShareDialog({ open, profile, onClose, children }: {
  open: boolean; profile: Profile; onClose: () => void
  /** Shown first: the profile page puts the preview of what others see here. */
  children?: ReactNode
}) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const link = folderLink(profile)
  const close = () => { setError(null); onClose() }
  const make = async () => {
    setError(null)
    setBusy(true)
    const r = await saveWithNewLink(profile.id, {})
    if (r.ok) await qc.invalidateQueries({ queryKey: ['auth-bundle'] })
    else setError(r.code)
    setBusy(false)
  }
  return (
    <Dialog open={open} title="แชร์แฟ้ม" onClose={close}>
      {children}
      {profile.visibility === 'private' ? (
        <>
          <p>แฟ้มตั้งเป็น “เฉพาะฉัน” อยู่ ยังไม่มีใครเปิดได้ ต้องเปลี่ยนระดับก่อนจึงแชร์ได้</p>
          <Link to="../profile#privacy" relative="path" className="inline-flex min-h-12 items-center self-start rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">เปลี่ยนว่าใครเห็นแฟ้มได้</Link>
        </>
      ) : (
        <>
          <p className="text-ink-soft">คนที่เปิดลิงก์เห็นเกียรติบัตรและผลงานที่คุณเปิดให้แสดง ไม่ต้องมีบัญชี</p>
          {link ? <ShareBox url={link} title="แฟ้มสะสมผลงาน" /> : <Button className="self-start" loading={busy} onClick={() => void make()}>สร้างลิงก์แชร์</Button>}
          <FormError code={error} />
        </>
      )}
      <Button variant="secondary" onClick={close} className="self-start">ปิด</Button>
    </Dialog>
  )
}
