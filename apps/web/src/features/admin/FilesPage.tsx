import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { listLibrary, manageLibraryFile, type FileKind, type FileSource, type LibraryFile } from '../../services/files'
import type { Database } from '../../types/database'
import { useReauth } from '../auth/useReauth'

type View = 'active' | 'trash'
type CertStatus = Database['public']['Enums']['cert_status']
const SOURCES: { id: FileSource | ''; label: string }[] = [{ id: '', label: 'ทุกแหล่ง' }, { id: 'ipfs', label: 'IPFS' }, { id: 'storage', label: 'ที่เก็บไฟล์ระบบ' }]
const KINDS: { id: FileKind | ''; label: string }[] = [{ id: '', label: 'ทุกชนิด' }, { id: 'pdf', label: 'PDF' }, { id: 'image', label: 'รูปภาพ' }, { id: 'other', label: 'อื่น ๆ' }]
const KIND_LABEL: Record<FileKind, string> = { pdf: 'PDF', image: 'รูปภาพ', other: 'อื่น ๆ' }
const DAY = 86_400_000

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 self-start rounded-md border border-ink bg-paper p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className="min-h-10 rounded-[calc(var(--r-md)-4px)] px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:bg-ink aria-pressed:text-on-dark">
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** File-type mark drawn in the world's line weight: a page with a fold, PDF or picture inside. */
function KindMark({ kind }: { kind: FileKind }) {
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-md border border-ink ${kind === 'pdf' ? 'bg-brand' : kind === 'image' ? 'bg-surface' : 'bg-paper'}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'image'
          ? <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8.5" /></>
          : <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" />{kind === 'pdf' && <path d="M8.5 13h7M8.5 16.5h5" />}</>}
      </svg>
    </span>
  )
}

const size = (b: number | null) => (b === null ? '—' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

/** /admin/files (D-036): every file in the system; delete = trash for 30 days, restore any time before the purge. */
export function FilesPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [view, setView] = useState<View>('active')
  const [source, setSource] = useState<FileSource | ''>('')
  const [kind, setKind] = useState<FileKind | ''>('')
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [trashing, setTrashing] = useState<LibraryFile | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const files = useQuery({
    queryKey: ['library', view, source, kind, q],
    queryFn: () => listLibrary({ view, source: source || undefined, kind: kind || undefined, q: q || undefined }),
  })
  const trashCount = useQuery({ queryKey: ['library', 'trash-count'], queryFn: async () => (await listLibrary({ view: 'trash' })).length })

  const refresh = () => qc.invalidateQueries({ queryKey: ['library'] })
  const open = async (f: LibraryFile) => {
    // Open the tab synchronously (popup blockers), then point it at the short-lived URL.
    const tab = window.open('', '_blank')
    const r = await manageLibraryFile(f.source, f.id, 'open')
    if (r.ok && r.data.url && tab) { tab.opener = null; tab.location.href = r.data.url }
    else { tab?.close(); notifyResult(r, '') }
  }
  const restore = async (f: LibraryFile) => {
    setBusy(f.id)
    const r = await manageLibraryFile(f.source, f.id, 'restore')
    setBusy(null)
    notifyResult(r, `กู้คืน "${f.name}" แล้ว`)
    if (r.ok) await refresh()
  }
  const confirmTrash = async () => {
    if (!trashing) return
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(trashing.id)
    const r = await manageLibraryFile(trashing.source, trashing.id, 'delete')
    setBusy(null)
    notifyResult(r, `ย้าย "${trashing.name}" ไปถังขยะแล้ว กู้คืนได้ภายใน 30 วัน`)
    if (!r.ok) return setError(r.code)
    setTrashing(null)
    await refresh()
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next: View = view === 'active' ? 'trash' : 'active'
    setView(next)
    document.getElementById(`files-tab-${next}`)?.focus()
  }

  const rows = files.data ?? []
  const searchActive = Boolean(q || source || kind)

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="คลังไฟล์" lead="ไฟล์ทั้งหมดในระบบ ทั้งต้นฉบับเกียรติบัตรบน IPFS และไฟล์ผลงานในที่เก็บไฟล์ระบบ ไฟล์ที่ลบจะอยู่ในถังขยะ 30 วันก่อนลบถาวร" />

      <div role="tablist" aria-label="มุมมอง" className="flex flex-wrap gap-2">
        {(['active', 'trash'] as View[]).map((v) => (
          <button key={v} role="tab" id={`files-tab-${v}`} aria-selected={view === v} aria-controls="files-panel" tabIndex={view === v ? 0 : -1}
            onClick={() => setView(v)} onKeyDown={onTabKey}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-ink px-4 font-medium transition-colors duration-150 hover:bg-surface aria-selected:bg-ink aria-selected:text-on-dark">
            {v === 'active' ? 'ไฟล์ทั้งหมด' : 'ถังขยะ'}
            {v === 'trash' && (trashCount.data ?? 0) > 0 && <span className="rounded-sm bg-brand px-1.5 text-ink tabular">{trashCount.data}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <Segmented label="แหล่งเก็บไฟล์" value={source} options={SOURCES} onChange={setSource} />
        <Segmented label="ชนิดไฟล์" value={kind} options={KINDS} onChange={setKind} />
        <form role="search" className="flex min-w-[16rem] flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()) }}>
          <label htmlFor="file-q" className="sr-only">ค้นหาไฟล์</label>
          <input id="file-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="ชื่อไฟล์ เจ้าของ หรือสถาบัน"
            className="min-h-12 min-w-0 flex-1 rounded-md border border-ink bg-paper px-4 text-base" />
          <Button type="submit">ค้นหา</Button>
        </form>
      </div>

      <div id="files-panel" role="tabpanel" aria-labelledby={`files-tab-${view}`} className="flex flex-col gap-4">
        {files.isPending && <p>กำลังโหลด…</p>}
        {files.isError && <FormError code={files.error.message === 'forbidden' ? 'forbidden' : 'network_error'} />}
        {files.data && rows.length === 0 && (
          <div className="rounded-lg bg-surface p-6 shadow-card">
            <p className="text-lg font-medium">{searchActive ? 'ไม่พบไฟล์ที่ตรงกับเงื่อนไข' : view === 'trash' ? 'ถังขยะว่างอยู่' : 'ยังไม่มีไฟล์ในระบบ'}</p>
            {searchActive && <p className="text-ink-soft">ลองเปลี่ยนแหล่งเก็บ ชนิดไฟล์ หรือคำค้น</p>}
          </div>
        )}
        {rows.length > 0 && (
          <ul className="flex flex-col">
            {rows.map((f) => {
              const daysLeft = f.purge_at ? Math.max(0, Math.ceil((new Date(f.purge_at).getTime() - Date.now()) / DAY)) : null
              let action: ReactNode = null
              if (view === 'trash') action = <Button loading={busy === f.id} onClick={() => void restore(f)}>กู้คืน</Button>
              else if (f.deletable) action = <Button variant="secondary" onClick={() => { setTrashing(f); setError(null) }}>ย้ายไปถังขยะ</Button>
              return (
                <li key={`${f.source}:${f.id}`} className="flex flex-col gap-3 border-t border-ink py-4 last:border-b sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <KindMark kind={f.kind} />
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium">{f.name}</span>
                      <span className="text-ink-soft">
                        {f.owner}{f.institution ? ` · ${f.institution}` : ''} · {KIND_LABEL[f.kind]} · {f.source === 'ipfs' ? 'IPFS' : 'ที่เก็บไฟล์ระบบ'} · {size(f.size_bytes)}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 text-ink-soft">
                        {view === 'trash'
                          ? <strong className="text-ink">ลบถาวรในอีก {daysLeft} วัน ({thaiDate(f.purge_at)})</strong>
                          : <>อัปโหลดเมื่อ {thaiDate(f.created_at)}</>}
                        {f.cert_status && <CertStatusBadge status={f.cert_status as CertStatus} />}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <Button variant="secondary" onClick={() => void open(f)}>เปิดไฟล์</Button>
                    {action}
                    {view === 'active' && !f.deletable && <span className="text-ink-soft">เกียรติบัตรยังมีผล ลบไม่ได้</span>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <Dialog open={trashing !== null} title="ย้ายไฟล์ไปถังขยะ" onClose={() => setTrashing(null)}>
        <p>"{trashing?.name}" จะหายจากแฟ้มสะสมผลงานและหน้าตรวจสอบทันที กู้คืนได้ภายใน 30 วัน หลังจากนั้นระบบจะลบถาวรและกู้คืนไม่ได้</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy === trashing?.id} onClick={() => void confirmTrash()}>ย้ายไปถังขยะ</Button>
          <Button variant="secondary" onClick={() => setTrashing(null)}>ปิด</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
