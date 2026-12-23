import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ShareBox } from '../../components/ShareBox'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { createBundleShare, createShareLink, listCertShareLinks, listShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'

const EXPIRY: { v: 7 | 30 | null; label: string }[] = [{ v: 7, label: '7 วัน' }, { v: 30, label: '30 วัน' }, { v: null, label: 'ไม่หมดอายุ' }]
const selectClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'

function linkState(l: ShareLink): { label: string; live: boolean } {
  if (l.revoked_at) return { label: 'ยกเลิกแล้ว', live: false }
  if (l.expires_at && new Date(l.expires_at) <= new Date()) return { label: 'หมดอายุแล้ว', live: false }
  return { label: l.expires_at ? `ใช้ได้ถึง ${thaiDate(l.expires_at)}` : 'ไม่หมดอายุ', live: true }
}

/** Make, show and revoke the /s/<token> links of one document. */
function LinkMaker({ linksKey, title, load, make }: {
  linksKey: string; title: string; load: () => Promise<ShareLink[]>; make: (days: 7 | 30 | null) => ReturnType<typeof createShareLink>
}) {
  const qc = useQueryClient()
  const [days, setDays] = useState<7 | 30 | null>(7)
  const [made, setMade] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const links = useQuery({ queryKey: ['share-links', linksKey], queryFn: load })

  const create = async () => {
    setBusy(true)
    setError(null)
    const r = await make(days)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setMade(r.data.url)
    await qc.invalidateQueries({ queryKey: ['share-links', linksKey] })
  }
  const revoke = async (l: ShareLink) => {
    const r = await revokeShareLink(l.id)
    notifyResult(r, 'ยกเลิกลิงก์แล้ว คนที่มีลิงก์นี้จะเปิดไฟล์ไม่ได้อีก')
    if (r.ok) {
      if (made === l.url) setMade(null)
      await qc.invalidateQueries({ queryKey: ['share-links', linksKey] })
    }
  }

  return (
    <>
      {made ? (
        <ShareBox url={made} title={title} />
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-medium">ลิงก์ใช้ได้นาน</span>
            <select className={selectClass} value={days ?? ''} onChange={(e) => setDays(e.target.value === '' ? null : (Number(e.target.value) as 7 | 30))}>
              {EXPIRY.map((x) => <option key={x.label} value={x.v ?? ''}>{x.label}</option>)}
            </select>
          </label>
          <Button loading={busy} onClick={() => void create()}>สร้างลิงก์แชร์</Button>
        </div>
      )}
      <FormError code={error} />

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
export function ItemShareDialog({ item, onClose }: { item: { id: string; title: string } | null; onClose: () => void }) {
  return (
    <Dialog open={item !== null} title={`แชร์ "${item?.title ?? ''}"`} onClose={onClose}>
      <p className="text-ink-soft">คนที่มีลิงก์เปิดดูไฟล์นี้ได้ชิ้นเดียว แม้แฟ้มสะสมผลงานจะตั้งเป็นเฉพาะฉัน ยกเลิกลิงก์ได้ทุกเมื่อ</p>
      {item && <LinkMaker key={item.id} linksKey={item.id} title={item.title} load={() => listShareLinks(item.id)} make={(days) => createShareLink(item.id, days)} />}
      <Button variant="secondary" onClick={onClose} className="self-start">ปิด</Button>
    </Dialog>
  )
}

/**
 * Share a certificate. The verify link shows the result only. The original file goes out only through a link the
 * owner makes, which can expire and be revoked (D-080); institution staff (no `owner`) get the verify link alone.
 */
export function CertShareDialog({ cert, owner = false, onClose }: { cert: { id: string; activity_name: string } | null; owner?: boolean; onClose: () => void }) {
  return (
    <Dialog open={cert !== null} title={`แชร์เกียรติบัตร "${cert?.activity_name ?? ''}"`} onClose={onClose}>
      {cert && <CertShare key={cert.id} cert={cert} owner={owner} />}
      <Button variant="secondary" onClick={onClose} className="self-start">ปิด</Button>
    </Dialog>
  )
}

function CertShare({ cert, owner }: { cert: { id: string; activity_name: string }; owner: boolean }) {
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
        <LinkMaker linksKey={cert.id} title={cert.activity_name} load={() => listCertShareLinks(cert.id)} make={(days) => createBundleShare([], [cert.id], days)} />
      ) : (
        <>
          <p className="text-ink-soft">คนที่เปิดลิงก์หรือสแกนคิวอาร์โค้ดจะเห็นผลการตรวจสอบจากบล็อกเชน แต่ดาวน์โหลดไฟล์ไม่ได้ ไม่ต้องมีบัญชี</p>
          <ShareBox url={`${window.location.origin}/verify/${cert.id}`} title={cert.activity_name} />
        </>
      )}
    </>
  )
}
