import { thaiDate } from '../../lib/format'
import { CheckIcon, CrossIcon } from '../../components/ui/Icons'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type DragEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { msgOf } from '../../lib/messages'
import { ACCEPT, uploadPortfolioFile } from '../../services/portfolio'
import { formatBytes, precheck } from './skills'

type Row = { key: string; file: File; state: 'waiting' | 'uploading' | 'done' | 'failed'; code?: string; pct: number }

const titleOf = (name: string) => name.replace(/\.[^.]+$/, '').slice(0, 200) || name.slice(0, 200)

export function UploadPage() {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [dragging, setDragging] = useState(false)
  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))

  const add = (files: FileList | null) => {
    if (!files) return
    setRows((rs) => [...rs, ...Array.from(files, (file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, file, state: 'waiting' as const, pct: 0 }))])
  }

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
      const r = await uploadPortfolioFile(row.file, titleOf(row.file.name), (pct) => patch(row.key, { pct }))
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
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl">{staffZone ? 'อัปโหลดไฟล์' : 'อัปโหลดเกียรติบัตร'}</h1>
      <p className="text-ink-soft">รับไฟล์ PDF, PNG และ JPG ขนาดไม่เกิน 4 MB ต่อไฟล์ พื้นที่รวม 50 MB ต่อบัญชี</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center ${dragging ? 'border-ink bg-surface-sunk' : 'border-rule bg-surface'}`}
      >
        <p>ลากไฟล์มาวางที่นี่ หรือ</p>
        <Button type="button" variant="secondary" onClick={() => input.current?.click()} disabled={running}>เลือกไฟล์</Button>
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="เลือกไฟล์ผลงาน"
          onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      </div>

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface p-3 shadow-card">
              <span className="min-w-0 flex-1 truncate">{r.file.name} <span className="text-sm text-ink-soft">({formatBytes(r.file.size)})</span></span>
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
              {r.state === 'failed' && r.code && <span className="w-full text-sm">{msgOf(r.code).title} — {msgOf(r.code).action ?? msgOf(r.code).detail}</span>}
              {!running && r.state !== 'done' && r.state !== 'uploading' && (
                <button type="button" className="min-h-11 underline" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>นำออก</button>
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
          <div role="progressbar" aria-label="ความคืบหน้ารวม" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall} className="h-3 overflow-hidden rounded-full border border-ink bg-paper">
            <div className="h-full rounded-full bg-brand transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${overall}%` }} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void start()} loading={running} disabled={!pending}>อัปโหลด</Button>
        <Link to="../documents" relative="path" className="inline-flex min-h-11 items-center underline">ไปที่ไฟล์ของฉัน</Link>
      </div>
    </section>
  )
}

const STATE_LABEL: Record<Row['state'], string> = {
  waiting: 'รออัปโหลด',
  uploading: 'กำลังอัปโหลด…',
  done: 'สำเร็จ',
  failed: 'ไม่สำเร็จ',
}
