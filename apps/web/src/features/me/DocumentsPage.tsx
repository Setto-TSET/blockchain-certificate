import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertShareDialog, ItemShareDialog } from './ShareDialogs'
import { notifyResult } from '../../lib/notify'
import { deletePortfolioItem, listPortfolio, listReceived, setItemPublic, signedUrl, type PortfolioItem } from '../../services/portfolio'
import { useAuth } from '../auth/useAuth'
import { formatBytes } from './skills'

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '—')

export function DocumentsPage() {
  const { session } = useAuth()
  const uid = session?.user.id ?? ''
  const qc = useQueryClient()
  const certs = useQuery({ queryKey: ['received', uid], queryFn: () => listReceived(uid), enabled: Boolean(uid) })
  const items = useQuery({ queryKey: ['portfolio', uid], queryFn: () => listPortfolio(uid), enabled: Boolean(uid) })
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['portfolio'] })

  const open = async (item: PortfolioItem) => {
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed URL.
    // (window.open with "noopener" returns null, so cut the opener link by hand instead.)
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    const r = await signedUrl(item.file_url)
    if (r.ok && tab) tab.location.href = r.data
    else {
      tab?.close()
      notifyResult(r.ok ? { ok: false, code: 'internal_error' } : r, '')
    }
  }

  const togglePublic = async (item: PortfolioItem) => {
    setBusy(item.id)
    const r = notifyResult(await setItemPublic(item.id, !item.is_public), item.is_public ? 'ซ่อนผลงานจากแฟ้มที่แชร์แล้ว' : 'แสดงผลงานในแฟ้มที่แชร์แล้ว')
    setBusy(null)
    if (r.ok) await refresh()
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(deleting.id)
    const r = notifyResult(await deletePortfolioItem(deleting), 'ลบผลงานแล้ว')
    setBusy(null)
    setDeleting(null)
    if (r.ok) await refresh()
  }

  const [sharingItem, setSharingItem] = useState<{ id: string; title: string } | null>(null)
  const [sharingCert, setSharingCert] = useState<{ id: string; activity_name: string; ipfs_cid: string | null } | null>(null)

  return (
    <section className="flex flex-col gap-8">
      <h1 className="font-display text-3xl">ตรวจสอบเอกสาร</h1>

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">เกียรติบัตรที่ได้รับ</h2>
        {certs.isPending && <p>กำลังโหลด…</p>}
        {certs.isError && <FormError code="network_error" />}
        {certs.data?.length === 0 && <p>ยังไม่มีเกียรติบัตร เมื่อสถาบันออกเกียรติบัตรให้อีเมลของคุณ เกียรติบัตรจะแสดงที่นี่</p>}
        <ul className="flex flex-col gap-2">
          {certs.data?.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface p-4 shadow-card">
              <div>
                <p className="font-semibold">{c.activity_name}</p>
                <p className="text-ink-soft">{c.institution_name} · {date(c.issued_at)}</p>
              </div>
              <CertStatusBadge status={c.status} />
              <span className="flex flex-wrap items-center gap-2">
                <Link to={`/verify/${c.id}`} className="inline-flex min-h-11 items-center underline">ตรวจสอบเกียรติบัตร</Link>
                {c.status === 'verified' && <Button variant="secondary" onClick={() => setSharingCert({ id: c.id, activity_name: c.activity_name, ipfs_cid: c.ipfs_cid ?? null })}>แชร์</Button>}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">ผลงาน</h2>
          <Link to="/me/upload" className="inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-on-dark">อัปโหลดผลงาน</Link>
        </div>
        {items.isPending && <p>กำลังโหลด…</p>}
        {items.isError && <FormError code="network_error" />}
        {items.data?.length === 0 && <p>ยังไม่มีผลงาน</p>}
        <ul className="flex flex-col gap-2">
          {items.data?.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4 shadow-card">
              <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                <p className="truncate font-semibold">{it.title}</p>
                <p className="text-ink-soft">{date(it.created_at)} · {formatBytes(it.size_bytes)}</p>
              </div>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="h-5 w-5" checked={it.is_public} disabled={busy === it.id} onChange={() => void togglePublic(it)} />
                <span>แสดงในแฟ้มที่แชร์</span>
              </label>
              <Button variant="secondary" onClick={() => void open(it)}>เปิดดู</Button>
              <Button variant="secondary" onClick={() => setSharingItem({ id: it.id, title: it.title })}>แชร์</Button>
              <Button variant="secondary" onClick={() => setDeleting(it)}>ลบ</Button>
            </li>
          ))}
        </ul>
      </div>

      <ItemShareDialog item={sharingItem} onClose={() => setSharingItem(null)} />
      <CertShareDialog cert={sharingCert} onClose={() => setSharingCert(null)} />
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
