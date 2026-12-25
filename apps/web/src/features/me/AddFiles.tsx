import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { CheckIcon, CrossIcon } from '../../components/ui/Icons'
import { msgOf } from '../../lib/messages'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { ACCEPT, uploadPortfolioFile } from '../../services/portfolio'
import { Picture } from './Picture'
import { formatBytes, precheck } from './skills'

/** `refused`: the browser already knows the API will not take this file, so it is never sent. */
type Row = { key: string; file: File; title: string; url: string; state: 'waiting' | 'uploading' | 'done' | 'failed' | 'refused'; code?: string; pct: number }
const PICK_ID = 'add-pick'
const titleOf = (name: string) => name.replace(/\.[^.]+$/, '').slice(0, 200) || name.slice(0, 200)
const toSend = (r: Row) => r.state === 'waiting' || r.state === 'failed'

/** The chosen files. They stay while the panel is closed, until the person leaves the page. `onAll`: every one was uploaded. */
export function useUploads(open: boolean, onAll: () => void) {
  const qc = useQueryClient()
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [all, setAll] = useState(false)
  // How the last run ended. Shown in the panel: a toast would lie over its buttons, out of reach behind the modal dialog.
  const [error, setError] = useState<string | null>(null)
  const [part, setPart] = useState<{ title: string; detail: string } | null>(null)
  const forget = () => { setError(null); setPart(null) }
  const stop = useRef(false)
  const openNow = useRef(open) // for the end of a run, which outlives the render that started it
  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))

  // Leaving during a run, or going Back out of the panel: the file being sent finishes, the rest are not sent.
  // A layout effect: a file that ends just as the panel goes away must not start the next one.
  useLayoutEffect(() => { openNow.current = open; if (!open) stop.current = true }, [open])
  useEffect(() => () => { stop.current = true; openNow.current = false }, [])
  // Uploaded files are in the folder now; they leave the list when the panel closes.
  useEffect(() => { if (!open && !running) { setPart(null); setRows((rs) => rs.filter((r) => r.state !== 'done')) } }, [open, running])
  // In an effect, so the guard that holds navigation during a run is already gone.
  useEffect(() => { if (all) { setAll(false); if (open) onAll() } }, [all]) // eslint-disable-line react-hooks/exhaustive-deps -- once for each finished run

  // Links to the files on this device: released with their row, and all of them on leaving the page.
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const now = new Set(rows.map((r) => r.url))
    for (const u of urls.current) if (!now.has(u)) URL.revokeObjectURL(u)
    urls.current = now
  }, [rows])
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u) }, [])

  const add = (files: FileList) => {
    // Read now: the list is live, and the input is emptied before React may run a state updater.
    const added = Array.from(files, (file): Row => {
      const code = precheck(file)
      return { key: crypto.randomUUID(), file, title: titleOf(file.name), url: URL.createObjectURL(file), state: code ? 'refused' : 'waiting', code: code ?? undefined, pct: 0 }
    })
    forget()
    setRows((rs) => [...rs, ...added])
  }

  const start = async () => {
    stop.current = false
    forget()
    setRunning(true)
    const todo = rows.filter(toSend)
    let ok = 0
    let failed = rows.filter((r) => r.state === 'refused').length
    let left = todo.length
    // One at a time: keeps each request under the body limit and the per-user rate limit predictable.
    for (const row of todo) {
      if (stop.current) break
      left--
      patch(row.key, { state: 'uploading', code: undefined, pct: 0 })
      const r = await uploadPortfolioFile(row.file, row.title.trim().slice(0, 200) || titleOf(row.file.name), (pct) => patch(row.key, { pct }))
      patch(row.key, r.ok ? { state: 'done', pct: 100 } : { state: 'failed', code: r.code, pct: 0 })
      if (r.ok) ok++
      else failed++
    }
    await qc.invalidateQueries({ queryKey: ['portfolio'] })
    setRunning(false) // only now: the panel stays locked until the folder shows what arrived
    // In the panel while it is there; a toast once the person has left it.
    if (ok === 0) return openNow.current ? setError('upload_all_failed') : void notifyResult({ ok: false, code: 'upload_all_failed' }, '')
    if (failed + left === 0) {
      notifySuccess('อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน', `${ok} ไฟล์ อยู่ในแฟ้มแล้ว เจ้าหน้าที่จะตรวจสอบให้`)
      return setAll(true)
    }
    const title = `อัปโหลดเสร็จ ${ok} ไฟล์ รอตรวจสอบยืนยัน`
    const detail = [failed && `ไม่สำเร็จ ${failed} ไฟล์ ดูสาเหตุในรายการ`, left && `ยังไม่ได้ส่ง ${left} ไฟล์`].filter(Boolean).join(' · ')
    if (openNow.current) setPart({ title, detail })
    else notifySuccess(title, detail)
  }

  return {
    rows, running, error, part, add, patch, start,
    remove: (key: string) => { forget(); setRows((rs) => rs.filter((r) => r.key !== key)) },
    ready: rows.filter(toSend).length,
  }
}
type Uploads = ReturnType<typeof useUploads>

/** A button that opens the file chooser, or the camera. */
export function PickButton({ onFiles, camera = false, disabled, id, className, children }: {
  onFiles: (files: FileList) => void; camera?: boolean; disabled?: boolean; id?: string; className?: string; children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button id={id} type="button" variant="secondary" className={className} disabled={disabled} onClick={() => input.current?.click()}>{children}</Button>
      <input ref={input} type="file" hidden multiple={!camera} accept={camera ? 'image/png,image/jpeg' : ACCEPT} capture={camera ? 'environment' : undefined}
        aria-label={camera ? 'ถ่ายรูปผลงาน' : 'เลือกไฟล์ผลงาน'} onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = '' }} />
    </>
  )
}

/** The first card of the folder: drop files on it, or choose them. */
export function AddTile({ up, onOpen }: { up: Uploads; onOpen: () => void }) {
  const [over, setOver] = useState(false)
  const take = (files: FileList) => { up.add(files); onOpen() }
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!up.running && e.dataTransfer.files.length) take(e.dataTransfer.files) }}
      className={`flex h-full min-h-56 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-field p-3 text-center ${over ? 'bg-picked' : ''}`}>
      <PickButton onFiles={take} disabled={up.running} className="px-4">เพิ่มไฟล์</PickButton>
      <PickButton camera onFiles={take} disabled={up.running} className="px-4 md:hidden">ถ่ายรูป</PickButton>
      {up.ready > 0
        ? <button type="button" onClick={onOpen} className="min-h-11 font-medium underline">{up.ready} ไฟล์รออยู่</button>
        : <p className="text-ink-soft">PDF หรือรูป ไม่เกิน 4 MB<span className="hidden md:inline"> ลากมาวางที่นี่ได้</span></p>}
    </div>
  )
}

export function AddPanel({ up, open, onClose }: { up: Uploads; open: boolean; onClose: () => void }) {
  const { rows, running, ready, error, part } = up
  return (
    <>
      <Dialog side open={open} locked={running} title="เพิ่มไฟล์" onClose={onClose}>
        <p className="text-ink-soft">รับไฟล์ PDF, PNG และ JPG ไม่เกิน 4 MB ต่อไฟล์ รวมไม่เกิน 50 MB ต่อบัญชี ไฟล์จะขึ้น "รอตรวจสอบยืนยัน" จนกว่าเจ้าหน้าที่จะตรวจ</p>
        {rows.length > 0 && (
          <ul aria-label="ไฟล์ที่เลือก" className="flex flex-col">
            {rows.map((r) => <FileRow key={r.key} r={r} up={up} />)}
          </ul>
        )}
        <FormError code={error} />
        <div>
          {/* Always there: a screen reader reads out what appears in it. */}
          <div role="status">
            {part && (
              <div className="mb-4 flex items-start gap-3 rounded-md border border-field bg-surface-sunk p-3">
                <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-field bg-brand text-ink"><CheckIcon size={16} /></span>
                <div className="min-w-0"><p className="font-semibold">{part.title}</p><p>{part.detail}</p></div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {rows.length > 0 && <Button onClick={() => void up.start()} loading={running} disabled={ready === 0}>{ready > 0 ? `อัปโหลด ${ready} ไฟล์` : 'อัปโหลด'}</Button>}
            <PickButton id={PICK_ID} onFiles={up.add} disabled={running}>{rows.length > 0 ? 'เลือกไฟล์เพิ่ม' : 'เลือกไฟล์'}</PickButton>
            <PickButton camera onFiles={up.add} disabled={running} className="md:hidden">ถ่ายรูป</PickButton>
          </div>
        </div>
      </Dialog>
      {/* Only while the panel is open: once it is left the rest are not sent, and a held close button would stay dead (DocumentsPage `go`). */}
      {running && open && <LeaveGuard canLeave uploading />}
    </>
  )
}

function FileRow({ r, up }: { r: Row; up: Uploads }) {
  const error = r.code ? msgOf(r.code) : null
  // A refused file is neither read nor opened: a web page opened from here would run as part of this site.
  const picture = (
    <Picture id={r.key} title={r.title} mime={r.state === 'refused' ? null : r.file.type} source={() => Promise.resolve({ ok: true, data: r.file.type.startsWith('image/') ? r.url : r.file })}
      className="rounded-sm border border-rule" />
  )
  return (
    <li className="flex gap-4 border-b border-rule py-4">
      {r.state === 'refused' ? <span className="w-20 shrink-0 self-start">{picture}</span>
        : <a href={r.url} target="_blank" rel="noreferrer" aria-label={`เปิด ${r.file.name} ในแท็บใหม่`} className="w-20 shrink-0 self-start">{picture}</a>}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {toSend(r) && !up.running ? (
          <label className="flex flex-col gap-1">
            <span className="font-medium">ชื่อที่จะแสดง</span>
            <input value={r.title} maxLength={200} onChange={(e) => up.patch(r.key, { title: e.target.value })} className="min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base" />
          </label>
        ) : <p className="font-medium wrap-anywhere">{r.title}</p>}
        <p className="text-ink-soft wrap-anywhere">{r.file.name} · {formatBytes(r.file.size)}</p>
        {r.state === 'uploading' && (
          <>
            <div role="progressbar" aria-label={`ความคืบหน้า ${r.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct} className="h-2 overflow-hidden rounded-full bg-surface-sunk">
              <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${r.pct}%` }} />
            </div>
            <p className="tabular">{r.pct >= 100 ? 'กำลังตรวจไฟล์…' : `กำลังอัปโหลด ${r.pct}%`}</p>
          </>
        )}
        {r.state === 'done' && <p className="flex items-center gap-1.5 font-medium text-seal"><CheckIcon size={18} />อัปโหลดแล้ว</p>}
        {error && <p className="flex items-start gap-1.5 text-void"><CrossIcon size={18} className="mt-1 shrink-0" /><span>{error.title} {error.action ?? error.detail}</span></p>}
        {!up.running && r.state !== 'done' && (
          <button type="button" aria-label={`นำ ${r.title} ออก`} className="min-h-11 self-start underline"
            onClick={() => { up.remove(r.key); document.getElementById(PICK_ID)?.focus() }}>นำออก</button>
        )}
      </div>
    </li>
  )
}
