import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { FileTypeTiles, ICON } from '../../components/FileTypeTiles'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { listLibrary, manageLibraryFile, type FileKind, type FileSource, type LibraryFile } from '../../services/files'
import type { Database } from '../../types/database'
import { useReauth } from '../auth/useReauth'

type View = 'active' | 'trash'
type CertStatus = Database['public']['Enums']['cert_status']
const SOURCES: { id: FileSource | ''; label: string }[] = [{ id: '', label: 'ทุกแหล่ง' }, { id: 'ipfs', label: 'IPFS' }, { id: 'storage', label: 'ที่เก็บไฟล์ระบบ' }]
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
    // Kind is filtered here, not on the server, so the type tiles can show a count for every kind.
    queryKey: ['library', view, source, q],
    queryFn: () => listLibrary({ view, source: source || undefined, q: q || undefined }),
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

  const all = files.data ?? []
  const rows = kind ? all.filter((f) => f.kind === kind) : all
  const searchActive = Boolean(q || source || kind)
  const count = (k: FileKind | '') => (k ? all.filter((f) => f.kind === k).length : all.length)
  const recent = view === 'active' && !q ? [...rows].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 3) : []

  const actionsFor = (f: LibraryFile): ReactNode => (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="secondary" className="min-h-11 px-4" onClick={() => void open(f)}>เปิดไฟล์</Button>
      {view === 'trash'
        ? <Button className="min-h-11 px-4" loading={busy === f.id} onClick={() => void restore(f)}>กู้คืน</Button>
        : f.deletable
          ? <Button variant="secondary" className="min-h-11 px-4" onClick={() => { setTrashing(f); setError(null) }}>ย้ายไปถังขยะ</Button>
          : <span className="text-ink-soft">ยังมีผล ลบไม่ได้</span>}
    </div>
  )

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="คลังไฟล์" lead="ไฟล์ทั้งหมดในระบบ ทั้งต้นฉบับเกียรติบัตรบน IPFS และไฟล์ผลงานในที่เก็บไฟล์ระบบ ไฟล์ที่ลบจะอยู่ในถังขยะ 30 วันก่อนลบถาวร" />

      <FileTypeTiles label="ชนิดไฟล์" value={kind} onChange={setKind} tiles={[
        { id: '', label: view === 'trash' ? 'ในถังขยะ' : 'ไฟล์ทั้งหมด', count: count(''), icon: view === 'trash' ? ICON.trash : ICON.all, tone: 'ink' },
        { id: 'pdf', label: 'PDF', count: count('pdf'), icon: ICON.pdf, tone: 'brand' },
        { id: 'image', label: 'รูปภาพ', count: count('image'), icon: ICON.image, tone: 'grey' },
        { id: 'other', label: 'อื่น ๆ', count: count('other'), icon: ICON.other, tone: 'paper' },
      ]} />

      <div className="flex flex-wrap items-end gap-4">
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
        <Segmented label="แหล่งเก็บไฟล์" value={source} options={SOURCES} onChange={setSource} />
        <form role="search" className="flex min-w-[16rem] flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()) }}>
          <label htmlFor="file-q" className="sr-only">ค้นหาไฟล์</label>
          <input id="file-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="ชื่อไฟล์ เจ้าของ หรือสถาบัน"
            className="min-h-12 min-w-0 flex-1 rounded-md border border-ink bg-paper px-4 text-base" />
          <Button type="submit">ค้นหา</Button>
        </form>
      </div>

      <div id="files-panel" role="tabpanel" aria-labelledby={`files-tab-${view}`} className="flex flex-col gap-6">
        {files.isPending && <p>กำลังโหลด…</p>}
        {files.isError && <FormError code={files.error.message === 'forbidden' ? 'forbidden' : 'network_error'} />}
        {files.data && rows.length === 0 && (
          <div className="rounded-lg bg-surface p-6 shadow-card">
            <p className="text-lg font-medium">{searchActive ? 'ไม่พบไฟล์ที่ตรงกับเงื่อนไข' : view === 'trash' ? 'ถังขยะว่างอยู่' : 'ยังไม่มีไฟล์ในระบบ'}</p>
            {searchActive && <p className="text-ink-soft">ลองเปลี่ยนชนิดไฟล์ แหล่งเก็บ หรือคำค้น</p>}
          </div>
        )}

        {recent.length > 0 && (
          <section aria-labelledby="files-recent" className="flex flex-col gap-3">
            <h2 id="files-recent" className="font-display text-xl">ไฟล์ล่าสุด</h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {recent.map((f) => (
                <li key={`r:${f.source}:${f.id}`} className="flex flex-col gap-3 rounded-lg bg-surface p-4 shadow-card">
                  <div className="flex items-start gap-3">
                    <KindMark kind={f.kind} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{f.name}</p>
                      <p className="truncate text-ink-soft">{f.owner}</p>
                    </div>
                  </div>
                  <p className="flex flex-wrap items-center justify-between gap-2 text-ink-soft">
                    <span>{thaiDate(f.created_at)} · {size(f.size_bytes)}</span>
                    {f.cert_status && <CertStatusBadge status={f.cert_status as CertStatus} />}
                  </p>
                  <Button variant="secondary" className="min-h-11 self-start px-4" onClick={() => void open(f)}>เปิดไฟล์</Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {rows.length > 0 && (
          <section aria-labelledby="files-table" className="flex flex-col gap-3">
            <h2 id="files-table" className="font-display text-xl">{view === 'trash' ? 'ไฟล์ในถังขยะ' : 'ไฟล์'} <span className="font-sans text-base font-normal text-ink-soft">({rows.length})</span></h2>
            <div className="overflow-x-auto rounded-lg bg-paper shadow-card">
              <table className="w-full min-w-[52rem] text-left">
                <thead className="bg-surface">
                  <tr>
                    <th className="p-4 font-medium">ชื่อไฟล์</th><th className="p-4 font-medium">เจ้าของ</th><th className="p-4 font-medium">ขนาด</th>
                    <th className="p-4 font-medium">{view === 'trash' ? 'ลบถาวรใน' : 'อัปโหลดเมื่อ'}</th><th className="p-4 font-medium">สถานะ</th>
                    <th className="p-4 text-right font-medium">การทำรายการ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => {
                    const daysLeft = f.purge_at ? Math.max(0, Math.ceil((new Date(f.purge_at).getTime() - Date.now()) / DAY)) : null
                    return (
                      <tr key={`${f.source}:${f.id}`} className="border-t border-ink">
                        <td className="p-4">
                          <span className="flex items-center gap-3">
                            <KindMark kind={f.kind} />
                            <span className="flex min-w-0 flex-col"><span className="font-medium">{f.name}</span><span className="text-ink-soft">{KIND_LABEL[f.kind]} · {f.source === 'ipfs' ? 'IPFS' : 'ที่เก็บไฟล์ระบบ'}</span></span>
                          </span>
                        </td>
                        <td className="p-4">{f.owner}{f.institution && <span className="block text-ink-soft">{f.institution}</span>}</td>
                        <td className="whitespace-nowrap p-4 tabular">{size(f.size_bytes)}</td>
                        <td className="whitespace-nowrap p-4">{view === 'trash' ? <strong>{daysLeft} วัน</strong> : thaiDate(f.created_at)}</td>
                        <td className="p-4">{f.cert_status ? <CertStatusBadge status={f.cert_status as CertStatus} /> : <span className="text-ink-soft">ผลงาน</span>}</td>
                        <td className="p-4">{actionsFor(f)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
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
