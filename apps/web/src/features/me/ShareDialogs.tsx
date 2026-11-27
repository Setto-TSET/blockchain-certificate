import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ShareBox } from '../../components/ShareBox'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { createShareLink, listShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'
const EXPIRY: { v: 7 | 30 | null; label: string }[] = [{ v: 7, label: '7 วัน' }, { v: 30, label: '30 วัน' }, { v: null, label: 'ไม่หมดอายุ' }]
const selectClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'

function linkState(l: ShareLink): { label: string; live: boolean } {
  if (l.revoked_at) return { label: 'ยกเลิกแล้ว', live: false }
  if (l.expires_at && new Date(l.expires_at) <= new Date()) return { label: 'หมดอายุแล้ว', live: false }
  return { label: l.expires_at ? `ใช้ได้ถึง ${thaiDate(l.expires_at)}` : 'ไม่หมดอายุ', live: true }
}

/** D-041: share one portfolio file with its own link (works even when the portfolio is private). */
export function ItemShareDialog({ item, onClose }: { item: { id: string; title: string } | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [days, setDays] = useState<7 | 30 | null>(7)
  const [made, setMade] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const links = useQuery({ queryKey: ['share-links', item?.id], queryFn: () => listShareLinks(item!.id), enabled: item !== null })

  const close = () => { setMade(null); setError(null); onClose() }
  const create = async () => {
    if (!item) return
    setBusy(true)
    setError(null)
    const r = await createShareLink(item.id, days)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setMade(r.data.url)
    await qc.invalidateQueries({ queryKey: ['share-links', item.id] })
  }
  const revoke = async (l: ShareLink) => {
    const r = await revokeShareLink(l.id)
    notifyResult(r, 'ยกเลิกลิงก์แล้ว คนที่มีลิงก์นี้จะเปิดไฟล์ไม่ได้อีก')
    if (r.ok) {
      if (made === l.url) setMade(null)
      await qc.invalidateQueries({ queryKey: ['share-links', item?.id] })
    }
  }

  return (
    <Dialog open={item !== null} title={`แชร์ "${item?.title ?? ''}"`} onClose={close}>
      <p className="text-ink-soft">คนที่มีลิงก์เปิดดูไฟล์นี้ได้ชิ้นเดียว แม้แฟ้มสะสมผลงานจะตั้งเป็นเฉพาะฉัน ยกเลิกลิงก์ได้ทุกเมื่อ</p>
      {made ? (
        <ShareBox url={made} title={item?.title ?? 'ผลงาน'} />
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
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-ink py-3 last:border-b">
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
      <Button variant="secondary" onClick={close} className="self-start">ปิด</Button>
    </Dialog>
  )
}

/** D-041: a certificate is shared as its verify page (proof from the chain) plus the original, verifiable PDF. */
export function CertShareDialog({ cert, onClose }: { cert: { id: string; activity_name: string; ipfs_cid: string | null } | null; onClose: () => void }) {
  const url = cert ? `${window.location.origin}/verify/${cert.id}` : ''
  return (
    <Dialog open={cert !== null} title={`แชร์เกียรติบัตร "${cert?.activity_name ?? ''}"`} onClose={onClose}>
      <p className="text-ink-soft">คนที่เปิดลิงก์หรือสแกนคิวอาร์โค้ดจะเห็นผลการตรวจสอบจากบล็อกเชน และดาวน์โหลดไฟล์ต้นฉบับได้ ไม่ต้องมีบัญชี</p>
      {cert && <ShareBox url={url} title={cert.activity_name} />}
      <div className="flex flex-wrap gap-2">
        {cert?.ipfs_cid && (
          <a href={`${gateway}/${cert.ipfs_cid}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-md border border-ink px-6 font-medium transition-colors duration-150 hover:bg-surface">
            ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)
          </a>
        )}
        <Button variant="secondary" onClick={onClose}>ปิด</Button>
      </div>
    </Dialog>
  )
}
