import { CertCode } from '../../components/CertCode'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertThumb } from '../../components/CertThumb'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { thaiDate } from '../../lib/format'
import { listIssued, PAGE_SIZE, retryCertificate, type IssuedCert } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { CertShareDialog } from '../me/ShareDialogs'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

/** Search box used by the book's institution pages (figs 15, 20, 22). */
export function SearchForm({ label, placeholder, onSearch, initial = '' }: { label: string; placeholder: string; onSearch: (q: string) => void; initial?: string }) {
  const [text, setText] = useState(initial)
  const submit = (e: FormEvent) => { e.preventDefault(); onSearch(text.trim()) }
  return (
    <form role="search" onSubmit={submit} className="flex w-full max-w-xl gap-2">
      <label htmlFor="page-q" className="sr-only">{label}</label>
      <input id="page-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder}
        className="min-h-12 min-w-0 flex-1 rounded-md border border-ink bg-paper px-4 text-base" />
      <Button type="submit">ค้นหา</Button>
    </form>
  )
}

/** /institution/:id/issued — book figs 20–21: every uploaded certificate as a thumbnail; open one for details and sharing. */
export function IssuedPage() {
  const { instId = '' } = useParams()
  const qc = useQueryClient()
  // Search and page live in the URL so a filtered list survives reload, back and sharing (D-061 R4).
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Math.max(0, Number(params.get('page')) || 0)
  const setView = (next: { q?: string; page?: number }) => setParams((p) => {
    const v = new URLSearchParams(p)
    const nq = next.q ?? q, np = next.page ?? page
    if (nq) v.set('q', nq); else v.delete('q')
    if (np) v.set('page', String(np)); else v.delete('page')
    return v
  }, { replace: true })
  const [open, setOpen] = useState<IssuedCert | null>(null)
  const [sharing, setSharing] = useState<IssuedCert | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const [busy, setBusy] = useState(false)
  const { ensure, dialog } = useReauth()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  // Always asks again: a certificate still waiting for the blockchain changes status by itself.
  const list = useQuery({ queryKey: ['issued', instId, page, q], queryFn: () => listIssued(instId, page, { q }), staleTime: 0 })
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE))

  const retry = async (c: IssuedCert) => {
    if (!(await ensure())) return setResult({ ok: false, code: 'reauth_required' })
    setBusy(true)
    const r = await retryCertificate(c.id)
    setBusy(false)
    setOpen(null)
    setResult(r.ok ? { ok: true, title: 'ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว', detail: `สถานะ: ${CERT_STATUS_LABEL[r.data.status]}` } : r)
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="เอกสารที่อัปโหลด" />
      <SearchForm label="ค้นหาเอกสาร" placeholder="ชื่อกิจกรรม หรือชื่อผู้รับ" initial={q} onSearch={(v) => setView({ q: v, page: 0 })} />
      {list.isPending && <SkeletonCards framed aspect="aspect-[4/3]" gridClass="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4" />}
      {list.isError && <FormError code="network_error" />}
      {list.data?.rows.length === 0 && <EmptyState title={q ? `ไม่พบเอกสารที่ตรงกับ “${q}”` : 'ยังไม่มีเกียรติบัตรที่อัปโหลด'} />}
      {list.data && list.data.rows.length > 0 && (
        <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
          {list.data.rows.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(c)}
                className="flex h-full w-full flex-col gap-2 rounded-lg bg-surface p-3 text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                <CertThumb cid={c.ipfs_cid} mime={c.mime_type} status={c.status} />
                <span className="font-medium leading-snug">{c.activity_name}</span>
                <span className="text-ink-soft">{c.recipient_name}</span>
                {/* D-077: status in words, not only the corner mark, plus the upload date to tell files apart at a glance. */}
                <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <CertStatusBadge status={c.status} />
                  <span className="text-ink-soft tabular">{thaiDate(c.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="เลื่อนหน้า" className="flex items-center gap-3">
          <Button variant="secondary" disabled={page === 0} onClick={() => setView({ page: page - 1 })}>ก่อนหน้า</Button>
          <span>หน้า {page + 1} / {pages}</span>
          <Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setView({ page: page + 1 })}>ถัดไป</Button>
        </nav>
      )}

      <Dialog open={open !== null} title={open?.activity_name ?? ''} onClose={() => setOpen(null)}>
        {open && (
          <div className="flex flex-col gap-4">
            <CertThumb cid={open.ipfs_cid} mime={open.mime_type} status={open.status} />
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[9rem_1fr]">
              <dt className="font-medium">ชื่อ-นามสกุล</dt><dd>{open.recipient_name}{open.student_email && <span className="block text-ink-soft">{open.student_email}</span>}</dd>
              <dt className="font-medium">สถาบัน</dt><dd>{inst.data?.name ?? '—'}</dd>
              <dt className="font-medium">กิจกรรม</dt><dd>{open.activity_name}</dd>
              <dt className="font-medium">รหัสเกียรติบัตร</dt><dd><CertCode id={open.id} label={false} /><span className="mt-1 block text-ink-soft">ใช้ตรวจสอบได้ที่หน้าตรวจสอบเกียรติบัตร</span></dd>
              <dt className="font-medium">สถานะ</dt><dd><CertStatusBadge status={open.status} /></dd>
              {open.revoke_reason && <><dt className="font-medium">เหตุผลที่เพิกถอน</dt><dd>{open.revoke_reason}</dd></>}
              <dt className="font-medium">เวลาอัปโหลด</dt><dd>{thaiDate(open.created_at)}</dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              {(open.status === 'verified' || open.status === 'unclaimed') && <Button onClick={() => { setSharing(open); setOpen(null) }}>แชร์</Button>}
              {open.ipfs_cid && (
                <a href={`${gateway}/${open.ipfs_cid}`} target="_blank" rel="noreferrer"
                  className="inline-flex min-h-12 items-center rounded-md border border-ink px-6 font-medium transition-colors duration-150 hover:bg-surface">เปิดไฟล์</a>
              )}
              {open.status === 'failed' && <Button variant="secondary" loading={busy} onClick={() => void retry(open)}>ลองอีกครั้ง</Button>}
              <Button variant="secondary" onClick={() => setOpen(null)}>ปิด</Button>
            </div>
          </div>
        )}
      </Dialog>
      <CertShareDialog cert={sharing ? { id: sharing.id, activity_name: sharing.activity_name, ipfs_cid: sharing.ipfs_cid ?? null } : null} onClose={() => setSharing(null)} />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </section>
  )
}
