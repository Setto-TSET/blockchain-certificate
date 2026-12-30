import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { Button } from '../../components/ui/Button'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SelectField } from '../../components/ui/SelectField'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { useUrlState } from '../../lib/useUrlState'
import { LIBRARY_LIMIT, listLibrary, manageLibraryFile, type FileKind, type FileSource, type LibraryFile } from '../../services/files'
import type { Database } from '../../types/database'
import { useReauth } from '../auth/useReauth'
import { formatBytes } from '../me/skills'

type View = 'active' | 'trash'
type CertStatus = Database['public']['Enums']['cert_status']
const SOURCE_LABEL: Record<FileSource, string> = { ipfs: 'IPFS', storage: 'ที่เก็บไฟล์ระบบ' }
const KIND_LABEL: Record<FileKind, string> = { pdf: 'PDF', image: 'รูปภาพ', other: 'อื่น ๆ' }
const SOURCES = Object.keys(SOURCE_LABEL) as FileSource[]
const KINDS = Object.keys(KIND_LABEL) as FileKind[]
const link = 'inline-flex min-h-11 items-center whitespace-nowrap font-medium underline'
const keyOf = (f: LibraryFile) => `${f.source}:${f.id}`
/** A source that gave as many as it can: the list, and its number, are not complete. */
const isCut = (list: LibraryFile[]) => SOURCES.some((s) => list.filter((f) => f.source === s).length >= LIBRARY_LIMIT)

/** File-type mark drawn in the world's line weight: a page with a fold, PDF or picture inside. */
function KindMark({ kind }: { kind: FileKind }) {
  return (
    <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-md border border-field ${kind === 'pdf' ? 'bg-brand' : kind === 'image' ? 'bg-surface' : 'bg-paper'}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'image'
          ? <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8.5" /></>
          : <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" />{kind === 'pdf' && <path d="M8.5 13h7M8.5 16.5h5" />}</>}
      </svg>
    </span>
  )
}

/** /admin/files (D-039): every file in the system; delete = trash for 30 days, restore any time before the purge. */
export function FilesPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [view, setView] = useUrlState<View>('view', 'active', ['active', 'trash'])
  const [text, setText] = useUrlState<string>('q', '')
  const [kind, setKind] = useUrlState<FileKind | ''>('kind', '', ['', ...KINDS])
  const [source, setSource] = useUrlState<FileSource | ''>('source', '', ['', ...SOURCES])
  const [, setParams] = useSearchParams()
  const [trashing, setTrashing] = useState<LibraryFile | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The identity check before a file goes to the trash. `press` moves on when the question goes away: its check then sends nothing.
  const [checking, setChecking] = useState(false)
  const press = useRef(0)
  useEffect(() => () => { press.current++ }, [])
  const closeTrash = () => { press.current++; setChecking(false); setTrashing(null) }

  const active = useQuery({ queryKey: ['library', 'active'], queryFn: () => listLibrary('active'), enabled: view === 'active' })
  const trash = useQuery({ queryKey: ['library', 'trash'], queryFn: () => listLibrary('trash') }) // also for the number on its button
  const inTrash = view === 'trash'
  const files = inTrash ? trash : active
  // A row that leaves the list after something was done to it takes the focus with it: the page heading gets it. After the dialog's own
  // effect has closed it: until then the heading cannot take the focus.
  const touched = useRef<string | null>(null)
  useEffect(() => {
    if (trashing || !touched.current || !files.data || files.data.some((f) => keyOf(f) === touched.current)) return
    touched.current = null
    focusHeading()
  }, [trashing, files.data])
  const reread = () => {
    void qc.invalidateQueries({ queryKey: ['admin-requests'] }) // a waiting document may have left the trash, or gone into it
    return qc.invalidateQueries({ queryKey: ['library'] })
  }
  /** What did not work names its file: several rows look alike. The list is read again, so that a file that is gone leaves it. */
  const failed = (f: LibraryFile, r: { ok: false; code: string }) => {
    notifyResult(r, '', `“${f.name}”`)
    void reread()
  }

  const open = async (f: LibraryFile) => {
    // Open the tab synchronously (popup blockers), then point it at the short-lived URL.
    const tab = window.open('', '_blank')
    const r = await manageLibraryFile(f.source, f.id, 'open')
    if (r.ok && r.data.url && tab) { tab.opener = null; tab.location.href = r.data.url }
    else {
      tab?.close()
      if (r.ok) notifyResult({ ok: false, code: 'internal_error' }, '', `“${f.name}”`)
      else { touched.current = keyOf(f); failed(f, r) }
    }
  }
  const restore = async (f: LibraryFile) => {
    if (busy) return
    setBusy(keyOf(f))
    const r = await manageLibraryFile(f.source, f.id, 'restore')
    touched.current = keyOf(f)
    if (r.ok) {
      notifyResult(r, `กู้คืน “${f.name}” แล้ว`)
      await reread()
    } else failed(f, r)
    setBusy(null)
  }
  const confirmTrash = async () => {
    if (!trashing) return
    setError(null)
    const mine = press.current
    setChecking(true)
    const ok = await ensure()
    if (mine !== press.current) return // closed while the identity was checked: that was the answer
    setChecking(false)
    if (!ok) return setError('reauth_required')
    setBusy(keyOf(trashing))
    const r = await manageLibraryFile(trashing.source, trashing.id, 'delete')
    touched.current = keyOf(trashing)
    if (!r.ok) { setBusy(null); void reread(); return setError(r.code) }
    notifyResult(r, `ย้าย “${trashing.name}” ไปถังขยะแล้ว กู้คืนได้ภายใน 30 วัน`)
    await reread()
    setBusy(null)
    setTrashing(null)
  }

  const all = files.data ?? []
  const words = text.trim().toLocaleLowerCase('th').split(/\s+/)
  const rows = all.filter((f) => {
    if ((kind && f.kind !== kind) || (source && f.source !== source)) return false
    const own = `${f.name} ${f.owner} ${f.institution ?? ''}`.toLocaleLowerCase('th')
    return words.every((w) => own.includes(w))
  })
  const cut = isCut(all)
  const turn = (to: View) => { setView(to); focusHeading(document.activeElement) }

  const columns: Column<LibraryFile>[] = [
    { head: 'ชื่อไฟล์', lead: true, cell: (f) => (
      <span className="flex items-center gap-3">
        <KindMark kind={f.kind} />
        <span className="min-w-0"><span className="block font-medium">{f.name}</span><span className="block text-ink-soft">{KIND_LABEL[f.kind]} · {SOURCE_LABEL[f.source]}</span></span>
      </span>
    ) },
    { head: 'เจ้าของ', cell: (f) => <>{f.owner}{f.institution && <span className="text-ink-soft md:block"><span className="md:hidden"> · </span>{f.institution}</span>}</> },
    { head: 'ขนาด', className: 'md:whitespace-nowrap tabular', cell: (f) => (f.size_bytes === null ? '—' : formatBytes(f.size_bytes)) },
    ...(inTrash ? [
      { head: 'ลบเมื่อ', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => <><span className="md:hidden">ลบเมื่อ </span>{thaiDate(f.deleted_at)}</> },
      { head: 'จะลบถาวร', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => <><span className="md:hidden">จะลบถาวร </span>{thaiDate(f.purge_at)}</> },
    ] : [{ head: 'อัปโหลดเมื่อ', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => thaiDate(f.created_at) }]),
    { head: 'สถานะ', cell: (f) => (f.cert_status ? <CertStatusBadge status={f.cert_status as CertStatus} /> : 'ผลงาน') },
    { head: <span className="sr-only">การทำรายการ</span>, className: 'max-md:basis-full', cell: (f) => (
      <span className="flex flex-wrap gap-x-5 text-ink md:-my-2">
        <button type="button" onClick={() => void open(f)} aria-label={`เปิดไฟล์ ${f.name}`} className={link}>เปิดไฟล์</button>
        {inTrash ? <button type="button" aria-disabled={busy !== null || undefined} aria-busy={busy === keyOf(f) || undefined} onClick={() => void restore(f)} aria-label={`กู้คืน ${f.name}`} className={`${link} aria-disabled:opacity-60`}>{busy === keyOf(f) ? 'กำลังกู้คืน…' : 'กู้คืน'}</button>
          : f.deletable && <button type="button" onClick={() => { setTrashing(f); setError(null) }} aria-label={`ย้าย ${f.name} ไปถังขยะ`} className={link}>ย้ายไปถังขยะ</button>}
      </span>
    ) },
  ]
  const title = inTrash ? 'ถังขยะ' : 'คลังไฟล์'

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={title} actions={inTrash
        ? <Button variant="secondary" onClick={() => turn('active')}>กลับไปคลังไฟล์</Button>
        : <Button variant="secondary" onClick={() => turn('trash')}>ถังขยะ{trash.data && ` (${isCut(trash.data) ? `${LIBRARY_LIMIT.toLocaleString('th-TH')}+` : trash.data.length.toLocaleString('th-TH')})`}</Button>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="col-span-2 md:col-span-1"><TextField label="ค้นหา" type="search" placeholder="ชื่อไฟล์ เจ้าของ หรือสถาบัน" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <SelectField label="ชนิดไฟล์" value={kind} onChange={(e) => setKind(e.target.value as FileKind | '')}>
          <option value="">ทุกชนิดไฟล์</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </SelectField>
        <SelectField label="แหล่งเก็บ" value={source} onChange={(e) => setSource(e.target.value as FileSource | '')}>
          <option value="">ทุกแหล่งเก็บ</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
        </SelectField>
      </div>

      {files.isRefetchError && <LoadError code={files.error.message === 'forbidden' ? 'forbidden' : 'network_error'} onRetry={files.refetch} />}
      {files.isPending ? <SkeletonRows />
        : files.isLoadingError ? <LoadError code={files.error.message === 'forbidden' ? 'forbidden' : 'network_error'} onRetry={files.refetch} />
          : (
            <>
              <div className="flex flex-col gap-1 text-ink-soft empty:hidden">
                {cut && <p role="status" className="font-medium text-ink">แสดงเฉพาะไฟล์ล่าสุด ไฟล์เก่ากว่านี้อาจไม่อยู่ในรายการ</p>}
                {!inTrash && rows.some((f) => !f.deletable) && <p>เกียรติบัตรที่ยังมีผลย้ายไปถังขยะไม่ได้ เพราะยังต้องใช้ตรวจสอบ</p>}
                {inTrash && rows.length > 0 && <p>ไฟล์อยู่ในถังขยะ 30 วันแล้วระบบจะลบถาวร กู้คืนได้ก่อนถึงวันนั้น</p>}
              </div>
              {rows.length === 0
                ? <EmptyState title={all.length > 0 ? 'ไม่พบไฟล์ที่ตรงกับเงื่อนไข' : inTrash ? 'ถังขยะว่างอยู่' : 'ยังไม่มีไฟล์ในระบบ'}
                  action={all.length > 0 && <Button variant="secondary" onClick={(e) => { setParams(inTrash ? { view: 'trash' } : {}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
                : <DataTable key={`${view} ${kind} ${source} ${text}`} compact stack="mark" caption={title} minWidth="56rem" rows={rows} rowKey={keyOf} pageSize={25} unit="ไฟล์" columns={columns} />}
            </>
          )}

      <Dialog open={trashing !== null} locked={busy !== null} title="ย้ายไฟล์ไปถังขยะ" onClose={closeTrash}>
        <p>“{trashing?.name}” จะหายจากแฟ้มสะสมผลงานและหน้าตรวจสอบทันที กู้คืนได้ภายใน 30 วัน หลังจากนั้นระบบจะลบถาวรและกู้คืนไม่ได้</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={checking || busy !== null} onClick={() => void confirmTrash()}>ย้ายไปถังขยะ</Button>
          <Button variant="secondary" disabled={busy !== null} onClick={closeTrash}>ยกเลิก</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
