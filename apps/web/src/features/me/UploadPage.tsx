import { thaiDate } from '../../lib/format'
import { CheckIcon, CrossIcon } from '../../components/ui/Icons'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { StickyActions } from '../../components/ui/StickyActions'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { msgOf } from '../../lib/messages'
import { ACCEPT, uploadPortfolioFile } from '../../services/portfolio'
import { formatBytes, precheck } from './skills'

type Row = { key: string; file: File; title: string; url: string; state: 'waiting' | 'uploading' | 'done' | 'failed'; code?: string; pct: number }

const titleOf = (name: string) => name.replace(/\.[^.]+$/, '').slice(0, 200) || name.slice(0, 200)

export function UploadPage() {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [dragging, setDragging] = useState(false)
  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))

  const add = (files: FileList | null) => {
    if (!files || files.length === 0) return
    setRows((rs) => [...rs, ...Array.from(files, (file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, file, title: titleOf(file.name), url: URL.createObjectURL(file), state: 'waiting' as const, pct: 0 }))])
  }

  const [selected, setSelected] = useState<string | null>(null)
  const current = rows.find((r) => r.key === selected) ?? rows[rows.length - 1] ?? null
  // Preview URLs are local blobs: release each when its row goes away and everything on leaving the page.
  const live = useRef(new Set<string>())
  useEffect(() => {
    const now = new Set(rows.map((r) => r.url))
    for (const u of live.current) if (!now.has(u)) URL.revokeObjectURL(u)
    live.current = now
  }, [rows])
  useEffect(() => () => { for (const u of live.current) URL.revokeObjectURL(u) }, [])
  const remove = (key: string) => setRows((rs) => rs.filter((x) => x.key !== key))

  const start = async () => {
    setRunning(true)
    let ok = 0
    let failed = 0
    // One at a time: keeps each request under the body limit and the per-user rate limit predictable.
    for (const row of rows.filter((r) => r.state === 'waiting' || r.state === 'failed')) {
      const pre = precheck(row.file)
      if (pre) {
        patch(row.key, { state: 'failed', code: pre })
        failed++
        continue
      }
      patch(row.key, { state: 'uploading', code: undefined, pct: 0 })
      const title = row.title.trim().slice(0, 200) || titleOf(row.file.name)
      const r = await uploadPortfolioFile(row.file, title, (pct) => patch(row.key, { pct }))
      patch(row.key, r.ok ? { state: 'done', pct: 100 } : { state: 'failed', code: r.code, pct: 0 })
      if (r.ok) ok++
      else failed++
    }
    setRunning(false)
    await qc.invalidateQueries({ queryKey: ['portfolio'] })
    // §8.1 + user request: the outcome is announced at the bottom-right; failures stay listed with their reason.
    if (ok > 0) notifySuccess(failed === 0 ? 'อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน' : `อัปโหลดเสร็จ ${ok} ไฟล์ รอตรวจสอบยืนยัน`,
      failed === 0 ? `${ok} ไฟล์ แสดงเครื่องหมาย ? จนกว่าจะผ่านการตรวจสอบ` : `ไม่สำเร็จ ${failed} ไฟล์ ดูสาเหตุในรายการ แก้ไฟล์แล้วกดอัปโหลดอีกครั้ง`)
    else if (failed > 0) notifyResult({ ok: false, code: 'upload_all_failed' }, '')
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    add(e.dataTransfer.files)
  }

  // Same page in the staff zone (/admin/upload) is named after the staff menu.
  const staffZone = useLocation().pathname.startsWith('/admin')
  const pending = rows.some((r) => r.state === 'waiting' || r.state === 'failed')
  // Overall progress weighted by file size, over the files in this run (done counts as 100).
  const runRows = rows.filter((r) => r.state !== 'waiting' || running)
  const totalBytes = runRows.reduce((a, r) => a + r.file.size, 0)
  const overall = totalBytes ? Math.round(runRows.reduce((a, r) => a + r.file.size * (r.state === 'done' ? 100 : r.state === 'failed' ? 0 : r.pct), 0) / totalBytes) : 0

  return (
    <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="font-display text-3xl">{staffZone ? 'อัปโหลดไฟล์' : 'อัปโหลดเกียรติบัตร'}</h1>
      <p className="text-ink-soft">รับไฟล์ PDF, PNG และ JPG ขนาดไม่เกิน 4 MB ต่อไฟล์ พื้นที่รวม 50 MB ต่อบัญชี</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center ${dragging ? 'border-field bg-surface-sunk' : 'border-rule bg-surface'}`}
      >
        <p>ลากไฟล์มาวางที่นี่ หรือ</p>
        <Button type="button" variant="secondary" onClick={() => input.current?.click()} disabled={running}>เลือกไฟล์</Button>
        {/* Phones: open the camera straight away to photograph a paper certificate (D-061 R3). */}
        <Button type="button" variant="secondary" className="md:hidden" onClick={() => camera.current?.click()} disabled={running}>ถ่ายรูป</Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="ถ่ายรูปผลงาน" tabIndex={-1}
          onChange={(e) => { add(e.target.files); e.target.value = '' }} />
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="เลือกไฟล์ผลงาน"
          onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      </div>

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {rows.map((r) => (
            <li key={r.key}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-md bg-paper p-3 shadow-card transition-[box-shadow] duration-150 ${current?.key === r.key ? 'ring-2 ring-ink' : ''}`}>
              <button type="button" onClick={() => setSelected(r.key)} aria-pressed={current?.key === r.key}
                className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md border border-field bg-paper">
                  {r.file.type.startsWith('image/') ? <img src={r.url} alt="" className="size-full object-cover" /> : <span className="font-display text-sm">PDF</span>}
                </span>
                <span className="min-w-0 truncate text-ink-soft">{r.file.name} ({formatBytes(r.file.size)})</span>
              </button>
              {(r.state === 'waiting' || r.state === 'failed') && !running ? (
                <label className="flex w-full flex-col gap-1">
                  <span className="font-medium">ชื่อที่จะแสดง</span>
                  <input value={r.title} maxLength={200} onFocus={() => setSelected(r.key)} onChange={(e) => patch(r.key, { title: e.target.value })}
                    className="min-h-11 rounded-md border border-field bg-paper px-3 text-base" />
                </label>
              ) : <span className="w-full font-medium">{r.title}</span>}
              <span className={`inline-flex items-center gap-2 tabular ${r.state === 'failed' ? 'text-void' : ''}`}>
                {r.state === 'done' && <CheckIcon size={18} className="text-seal" />}{r.state === 'failed' && <CrossIcon size={18} />}
                {r.state === 'uploading' ? (r.pct >= 100 ? 'กำลังตรวจไฟล์…' : `กำลังอัปโหลด ${r.pct}%`) : STATE_LABEL[r.state]}
              </span>
              {(r.state === 'uploading' || r.state === 'done') && (
                <span role="progressbar" aria-label={`ความคืบหน้า ${r.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.state === 'done' ? 100 : r.pct}
                  className="h-2 w-full overflow-hidden rounded-full bg-surface-sunk">
                  <span className={`block h-full rounded-full transition-[width] duration-300 ease-[var(--ease-out)] ${r.state === 'done' ? 'bg-seal' : r.pct >= 100 ? 'animate-pulse bg-ink' : 'bg-ink'}`}
                    style={{ width: `${r.state === 'done' ? 100 : r.pct}%` }} />
                </span>
              )}
              {r.state === 'failed' && r.code && <span className="w-full">{msgOf(r.code).title} — {msgOf(r.code).action ?? msgOf(r.code).detail}</span>}
              {!running && r.state !== 'done' && r.state !== 'uploading' && (
                <button type="button" className="min-h-11 underline" onClick={(e) => { e.stopPropagation(); remove(r.key) }}>นำออก</button>
              )}
            </li>
          ))}
        </ul>
      )}

      <p><span className="font-medium">วันที่อัปโหลด</span> {thaiDate(new Date().toISOString())}</p>
      <p className="text-ink-soft">ไฟล์ที่อัปโหลดเองจะมีเครื่องหมาย ? ในหน้าตรวจสอบเอกสาร เพราะยังไม่ได้รับการยืนยันจากสถาบันบนบล็อกเชน</p>
      {running && (
        <div className="flex flex-col gap-1" aria-live="polite">
          <div className="flex justify-between"><span className="font-medium">ความคืบหน้ารวม</span><span className="font-display tabular">{overall}%</span></div>
          <div role="progressbar" aria-label="ความคืบหน้ารวม" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall} className="h-3 overflow-hidden rounded-full border border-field bg-paper">
            <div className="h-full rounded-full bg-brand transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${overall}%` }} />
          </div>
        </div>
      )}
      <StickyActions className="max-md:bg-surface">
        <Button onClick={() => void start()} loading={running} disabled={!pending}>อัปโหลด</Button>
        <Link to="../documents" relative="path" className="inline-flex min-h-11 items-center underline">ไปที่ไฟล์ของฉัน</Link>
      </StickyActions>
    </div>

    {/* Preview of the selected file (user request): images and PDFs render from the local file before anything is sent. */}
    <aside aria-label="ตัวอย่างไฟล์" className="flex min-w-0 flex-col gap-3 rounded-lg bg-paper p-4 shadow-card lg:sticky lg:top-24">
      <h2 className="font-display text-xl">ตัวอย่าง</h2>
      {current ? (
        <>
          <div key={current.key} className="animate-enter grid aspect-[4/3] place-items-center overflow-hidden rounded-md border border-field bg-surface-sunk">
            {current.file.type.startsWith('image/')
              ? <img src={current.url} alt={`ตัวอย่าง ${current.title}`} className="size-full object-contain" />
              : current.file.type === 'application/pdf'
                ? <iframe src={`${current.url}#toolbar=0&navpanes=0`} title={`ตัวอย่าง ${current.title}`} className="size-full bg-paper" />
                : <p className="p-6 text-center text-ink-soft">แสดงตัวอย่างไฟล์ชนิดนี้ไม่ได้</p>}
          </div>
          <p className="font-medium">{current.title || 'ยังไม่ได้ตั้งชื่อ'}</p>
          <p className="text-ink-soft">{current.file.name} · {formatBytes(current.file.size)}{rows.length > 1 ? ` · ไฟล์ที่ ${rows.indexOf(current) + 1} จาก ${rows.length}` : ''}</p>
        </>
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-md border-2 border-dashed border-ink/30 p-6 text-center text-ink-soft">
          เลือกไฟล์แล้วตัวอย่างจะแสดงที่นี่ แก้ชื่อที่จะแสดงได้ก่อนกดอัปโหลด
        </div>
      )}
    </aside>
    </section>
  )
}

const STATE_LABEL: Record<Row['state'], string> = {
  waiting: 'รออัปโหลด',
  uploading: 'กำลังอัปโหลด…',
  done: 'สำเร็จ',
  failed: 'ไม่สำเร็จ',
}
