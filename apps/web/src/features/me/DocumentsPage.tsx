import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { DocMark } from '../../components/CertThumb'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { useUrlState } from '../../lib/useUrlState'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { useAuth } from '../auth/useAuth'
import { AddPanel, AddTile, useUploads } from './AddFiles'
import { DocPanel, DocStatus } from './DocPanel'
import { canPick, docKey, docMark, docSource, docsOf, docTitle, MAX_SHARE, saveDoc, showDocs, type Doc, type Sort } from './docs'
import { DocPicture } from './Picture'
import { BundleShareDialog, FolderShareDialog, folderLink } from './ShareDialogs'

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-4'
const FILTERS: { mark: '' | DocMark; label: string }[] = [
  { mark: '', label: 'ทั้งหมด' }, { mark: 'ok', label: 'ผ่านการยืนยัน' }, { mark: 'unknown', label: 'รอตรวจสอบยืนยัน' }, { mark: 'revoked', label: 'ไม่ผ่าน / ถูกเพิกถอน' },
]
const FOUND_BY = ['status', 'q'] // what hides documents; the order does not
const without = (p: URLSearchParams, ...keys: string[]) => { const next = new URLSearchParams(p); for (const k of keys) next.delete(k); return next }
const ON_DARK = 'inline-flex min-h-12 items-center rounded-full border border-on-dark px-6 font-medium disabled:opacity-60'

/** /me/documents and /admin/documents: every certificate and upload in one folder. The open document (?doc=) and the add panel (?add=1)
 *  are in the address, so Back closes them; so are the filter, the search and the order, which a panel's entry keeps. */
export function DocumentsPage() {
  const { session, profile } = useAuth()
  const uid = session?.user.id ?? ''
  const qc = useQueryClient()
  const certs = useQuery({ queryKey: ['received', uid], queryFn: () => listReceived(uid), enabled: Boolean(uid) })
  const items = useQuery({ queryKey: ['portfolio', uid], queryFn: () => listPortfolio(uid), enabled: Boolean(uid) })
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const staffZone = location.pathname.startsWith('/admin')
  const [mark, setMark] = useUrlState<'' | DocMark>('status', '', FILTERS.map((f) => f.mark))
  const [text, setText] = useUrlState<string>('q', '')
  const [order, setOrder] = useUrlState<Sort>('sort', 'newest', ['newest', 'oldest', 'name'])
  const [sharing, setSharing] = useState<'folder' | 'picked' | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null) // null: not selecting
  const [saving, setSaving] = useState(false)

  const clear = () => setParams((p) => without(p, ...FOUND_BY), { replace: true }) // in one change: a second one in the same moment would undo it

  // A panel opened here has its own history entry, marked in its state: closing goes back over it. One that came with the address is
  // closed in place. `leaving`: a second close (a double press, the dialog's own close event) must not go back again.
  // `fresh`: without filters too. The entry behind the panel has its own copy of them, so they go once it is back.
  const leaving = useRef(false)
  const clearing = useRef(false)
  useEffect(() => {
    leaving.current = false
    if (clearing.current) { clearing.current = false; clear() }
  }, [location.key]) // eslint-disable-line react-hooks/exhaustive-deps -- once for each entry
  const go = (to: { doc: string } | { add: '1' } | null, fresh = false) => {
    if (to === null) {
      if (leaving.current || !(params.has('doc') || params.has('add'))) return
      if ((location.state as { panel?: boolean } | null)?.panel) { leaving.current = true; clearing.current = fresh; return void navigate(-1) }
    }
    setParams((p) => {
      const next = without(p, 'doc', 'add', ...(fresh ? FOUND_BY : []))
      for (const [k, v] of Object.entries(to ?? {})) next.set(k, v)
      return next
    }, to ? { state: { panel: true } } : { replace: true })
  }

  const adding = params.get('add') === '1'
  const up = useUploads(adding, () => go(null, true))
  const docs = docsOf(certs.data ?? [], items.data ?? [])
  const loading = certs.isPending || items.isPending
  const failed = certs.isLoadingError || items.isLoadingError // nothing to show; a refresh that failed keeps the list
  const wanted = params.get('doc')
  const open = loading ? null : docs.find((d) => docKey(d) === wanted) ?? null

  // Nothing to return to after a panel closes (its card was deleted, or it came with the address): the page heading takes the focus.
  const panel = adding || open !== null
  const was = useRef(panel)
  useEffect(() => {
    if (was.current && !panel) focusHeading()
    was.current = panel
  }, [panel])

  const bar = useRef<HTMLParagraphElement>(null)
  const pickButton = useRef<HTMLButtonElement>(null)
  const selecting = picked !== null
  const wasSelecting = useRef(false)
  useEffect(() => {
    if (selecting) bar.current?.focus()
    else if (wasSelecting.current) pickButton.current?.focus()
    wasSelecting.current = selecting
    if (!selecting) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setPicked(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecting])

  if (!profile) return null

  const tools = docs.length > 8
  const shown = showDocs(docs, { mark, q: tools ? text : '', sort: tools ? order : 'newest' })
  const chosen = docs.filter((d) => picked?.has(docKey(d)))
  const full = chosen.length >= MAX_SHARE
  const toggle = (d: Doc) => setPicked((was) => { const next = new Set(was); if (!next.delete(docKey(d))) next.add(docKey(d)); return next })
  const link = folderLink(profile)
  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email

  const retry = async (button: Element) => {
    await Promise.all([certs.isError ? certs.refetch() : certs, items.isError ? items.refetch() : items])
    focusHeading(button) // failed again too: a list without data goes back to loading, and the button with it
  }
  const saveAll = async () => {
    setSaving(true)
    let ok = 0
    for (const d of chosen) if ((await saveDoc(d)).ok) ok++
    setSaving(false)
    if (ok === chosen.length) notifyResult({ ok: true, data: undefined }, `ดาวน์โหลดแล้ว ${ok} ไฟล์`)
    else notifyResult({ ok: false, code: 'download_incomplete' }, '', `สำเร็จ ${ok} ไฟล์ ไม่สำเร็จ ${chosen.length - ok} ไฟล์`)
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="relative flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand px-5 py-5 md:px-8">
        <h1 id="page-heading" tabIndex={-1} className="sr-only">{staffZone ? 'ไฟล์ของฉัน' : 'แฟ้มสะสมผลงาน'}</h1>
        <div className="flex min-w-0 items-center gap-4">
          <span className="size-16 shrink-0 overflow-hidden rounded-full border-2 border-paper md:size-20"><ProfileCover small tone="dark" name={name} image={profile.avatar_url} /></span>
          <div className="min-w-0">
            <p className="wrap-anywhere font-display text-2xl font-medium leading-[var(--leading-heading)]">{name}</p>
            <p>ใครเห็นแฟ้มได้: {VISIBILITY_LABEL[profile.visibility]}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setSharing('folder')}>แชร์แฟ้ม</Button>
          {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-field bg-paper px-6 font-medium transition-colors duration-150 hover:bg-surface">ดูแบบที่ผู้อื่นเห็น</a>}
        </div>
      </header>

      {/* It stays under the header, so what follows it needs room for both when Shift+Tab reaches it (three lines on a phone at the limit). */}
      {selecting && (
        <div className="on-dark sticky top-20 z-10 flex flex-wrap items-center gap-3 rounded-lg bg-deep px-5 py-3 text-on-dark [&~:not(dialog)_:is(button,input,select)]:scroll-mt-56">
          <p ref={bar} tabIndex={-1} aria-live="polite" className="mr-auto font-medium">เลือกแล้ว {chosen.length} รายการ{full && ` ครบ ${MAX_SHARE} รายการแล้ว เลือกเพิ่มไม่ได้`}</p>
          <button type="button" disabled={chosen.length === 0} onClick={() => setSharing('picked')} className="inline-flex min-h-12 items-center rounded-full bg-mint px-6 font-medium text-deep disabled:opacity-60">แชร์ที่เลือก</button>
          <button type="button" disabled={chosen.length === 0} aria-busy={saving || undefined} onClick={saving ? undefined : () => void saveAll()} className={ON_DARK}>{saving ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด'}</button>
          <button type="button" onClick={() => setPicked(null)} className={ON_DARK}>ยกเลิก</button>
        </div>
      )}

      {failed && !loading && (
        <div className="flex flex-col gap-3">
          <FormError code="network_error" />
          {docs.length > 0 && <p>รายการด้านล่างยังไม่ครบ</p>}
          <Button className="self-start" onClick={(e) => void retry(e.currentTarget)}>ลองอีกครั้ง</Button>
        </div>
      )}
      {wanted && !loading && !failed && !open && (
        <EmptyState title="ไม่พบเอกสารนี้ในแฟ้ม">เอกสารอาจถูกลบไปแล้ว หรือลิงก์ไม่ครบ</EmptyState>
      )}

      {docs.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button key={f.mark} type="button" aria-pressed={mark === f.mark} onClick={() => setMark(f.mark)}
                  className="min-h-11 rounded-full border border-field bg-paper px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
                  {f.label} <span className="tabular">{docs.filter((d) => !f.mark || docMark(d) === f.mark).length}</span>
                </button>
              ))}
            </div>
            {!selecting && docs.some(canPick) && (
              <button ref={pickButton} type="button" onClick={() => setPicked(new Set())} className="min-h-11 px-2 font-medium underline sm:ml-auto">เลือกหลายรายการ</button>
            )}
          </div>
          {tools && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,28rem)_auto] sm:justify-start">
              <TextField label="ค้นหาในแฟ้ม" type="search" placeholder="ชื่อเอกสาร หรือชื่อสถาบัน" value={text} onChange={(e) => setText(e.target.value)} />
              <label className="flex flex-col gap-1">
                <span className="font-medium">เรียงตาม</span>
                <select value={order} onChange={(e) => setOrder(e.target.value as Sort)} className="min-h-12 rounded-md border border-field bg-paper px-4 text-base">
                  <option value="newest">ล่าสุดก่อน</option><option value="oldest">เก่าก่อน</option><option value="name">ชื่อ ก-ฮ</option>
                </select>
              </label>
            </div>
          )}
        </div>
      )}

      {loading ? <SkeletonCards framed aspect="aspect-[4/3]" gridClass={GRID} /> : (
        <ul aria-label="เอกสารในแฟ้ม" className={GRID}>
          {!selecting && <li><AddTile up={up} onOpen={() => go({ add: '1' })} /></li>}
          {shown.map((d) => (
            <li key={docKey(d)}>
              {picked ? <PickCard doc={d} checked={picked.has(docKey(d))} full={full} onToggle={() => toggle(d)} />
                : (
                  <button type="button" onClick={() => go({ doc: docKey(d) })} className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-paper text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                    <CardBody doc={d} />
                  </button>
                )}
            </li>
          ))}
        </ul>
      )}
      {!loading && !failed && docs.length === 0 && <EmptyState title="ยังไม่มีเอกสาร">เกียรติบัตรที่สถาบันอัปโหลดให้อีเมลของคุณจะแสดงที่นี่</EmptyState>}
      {docs.length > 0 && shown.length === 0 && (
        <EmptyState title="ไม่พบเอกสาร" action={<Button variant="secondary" onClick={() => { clear(); focusHeading(document.activeElement) }}>ล้างการค้นหา</Button>}>ไม่มีเอกสารที่ตรงกับคำค้นหรือสถานะที่เลือก</EmptyState>
      )}

      <DocPanel doc={open} onClose={() => go(null)} onDeleted={() => {
        // Its card leaves the page with it, so the focus must not go back there.
        qc.setQueryData<typeof items.data>(['portfolio', uid], (all) => all?.filter((i) => `item-${i.id}` !== wanted))
        go(null)
      }} />
      <AddPanel up={up} open={adding} onClose={() => go(null)} />
      <FolderShareDialog open={sharing === 'folder'} profile={profile} onClose={() => setSharing(null)} />
      <BundleShareDialog open={sharing === 'picked'} docs={chosen} onClose={(shared) => { setSharing(null); if (shared) setPicked(null) }} />
    </section>
  )
}

function CardBody({ doc }: { doc: Doc }) {
  return (
    <>
      <DocPicture doc={doc} className="border-b border-rule" />
      <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <span className="font-medium leading-snug wrap-anywhere">{docTitle(doc)}</span>
        <span className="text-ink-soft wrap-anywhere">{docSource(doc)}</span>
        <span className="mt-auto pt-1"><DocStatus doc={doc} /></span>
      </span>
    </>
  )
}

function PickCard({ doc, checked, full, onToggle }: { doc: Doc; checked: boolean; full: boolean; onToggle: () => void }) {
  const disabled = !canPick(doc) || (full && !checked)
  return (
    <label className={`relative flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus ${checked ? 'ring-3 ring-primary' : ''} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onToggle} className="absolute left-3 top-3 z-1 size-6 accent-primary outline-none" />
      <CardBody doc={doc} />
    </label>
  )
}
