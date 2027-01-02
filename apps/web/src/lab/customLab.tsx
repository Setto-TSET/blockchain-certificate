// D-073 prototype lab (dev only, not in the app build): try แบบเกียรติบัตรของสถาบัน end to end on this machine.
// The design never leaves the browser except to the local render server (apps/api/scripts/custom-lab-server.ts).
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { Button } from '../components/ui/Button'
import { CustomTemplateField } from '../features/institution/CustomTemplateField'
import type { CustomLayout } from '../features/institution/customLayout'

const RENDER_URL = 'http://localhost:3199/render'
type Out = { name: string; url?: string; error?: string }

const base64 = async (f: File) => {
  const bytes = new Uint8Array(await f.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function Lab() {
  const file = useRef<File | null>(null)
  const [layout, setLayout] = useState<CustomLayout | null>(null)
  const [names, setNames] = useState('สมหญิง ใจดี\nนายสมชาย รักเรียนยิ่งกว่าใครในโรงเรียนแห่งนี้ทั้งหมด\nJane Doe')
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<Out[]>([])
  const [shown, setShown] = useState(0)
  useEffect(() => () => out.forEach((o) => o.url && URL.revokeObjectURL(o.url)), [out])

  const list = names.split('\n').map((s) => s.trim()).filter(Boolean)
  const run = async () => {
    if (!file.current || !layout) return
    setBusy(true)
    const background = await base64(file.current)
    const { background_url: _u, ...rest } = layout
    const results: Out[] = []
    for (const name of list) {
      try {
        const r = await fetch(RENDER_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ background, name, preview, layout: rest }) })
        if (!r.ok) results.push({ name, error: ((await r.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${r.status}` })
        else results.push({ name, url: URL.createObjectURL(await r.blob()) })
      } catch {
        results.push({ name, error: 'ต่อเซิร์ฟเวอร์สร้าง PDF ไม่ได้ (localhost:3199)' })
      }
    }
    setOut(results)
    setShown(0)
    setBusy(false)
  }
  const current = out[shown]

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">ทดลองแบบเกียรติบัตรของสถาบัน</h1>
        <p className="leading-relaxed text-ink-soft">หน้าทดลองในเครื่องเท่านั้น ไม่บันทึกข้อมูล ไม่อัปโหลดขึ้นระบบ ไม่บันทึกลงบล็อกเชน</p>
      </header>
      <CustomTemplateField value={layout} onChange={setLayout} sampleName={list[0] ?? ''}
        upload={async (f) => { file.current = f; return { ok: true, data: { url: URL.createObjectURL(f) } } }} />
      <label className="flex flex-col gap-1">
        <span className="font-medium">รายชื่อผู้รับ (บรรทัดละ 1 คน)</span>
        <textarea rows={4} value={names} onChange={(e) => setNames(e.target.value)} className="w-full rounded-md border border-field bg-paper px-4 py-2 text-base leading-relaxed" />
      </label>
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} className="size-5" />
        <span>ใส่ลายน้ำ "ตัวอย่าง"</span>
      </label>
      <Button type="button" loading={busy} disabled={!layout || list.length === 0} onClick={() => void run()} className="w-fit">
        สร้าง PDF ตัวอย่าง ({list.length} ใบ)
      </Button>
      {out.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {out.map((o, i) => (
              <button key={i} type="button" onClick={() => setShown(i)} aria-pressed={i === shown}
                className="min-h-11 rounded-md border border-rule bg-surface px-3 aria-pressed:border-ink aria-pressed:font-semibold">
                {i + 1}. {o.name.length > 24 ? `${o.name.slice(0, 24)}…` : o.name}{o.error ? ' (ไม่สำเร็จ)' : ''}
              </button>
            ))}
          </div>
          {current?.error && <p role="alert" className="text-ink">{current.error}</p>}
          {current?.url && (
            <>
              <iframe title="เกียรติบัตรตัวอย่าง" src={`${current.url}#toolbar=0&view=FitH`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />
              <a href={current.url} download={`custom-${shown + 1}.pdf`} className="w-fit underline">ดาวน์โหลด PDF ใบนี้</a>
            </>
          )}
        </section>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Lab /></StrictMode>)
