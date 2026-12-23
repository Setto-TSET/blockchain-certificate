import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import type { Result } from '../auth/session'

import { checkBackground, clamp, DEFAULT_LAYOUT, placeAt, type CustomLayout } from './customLayout'

// D-073 prototype (not wired into งานออกเกียรติบัตรหลายใบ yet): แบบเกียรติบัตรของสถาบัน.
/**
 * Upload a blank design, then click (or use the arrow keys) to place ชื่อผู้รับ. The on-screen name is an approximation;
 * the exact file comes from the server renderer. `upload` is injected so this stays independent of the services layer.
 */
export function CustomTemplateField({ value, onChange, sampleName, upload }: {
  value: CustomLayout | null; onChange: (v: CustomLayout) => void; sampleName: string
  upload: (file: File) => Promise<Result<{ url: string }>>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [local, setLocal] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [width, setWidth] = useState(842)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setLocal(null)
    setCode(null)
    const bad = checkBackground(file)
    if (bad) return setLocal(bad)
    setBusy(true)
    const r = await upload(file)
    setBusy(false)
    if (input.current) input.current.value = ''
    if (!r.ok) return setCode(r.code)
    onChange({ ...DEFAULT_LAYOUT, ...value, background_url: r.data.url })
  }
  const set = (p: Partial<CustomLayout>) => { if (value) onChange({ ...value, ...p }) }
  const click = (e: MouseEvent<HTMLDivElement>) => set(placeAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()))
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!value) return
    const d = ({ ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] } as Record<string, [number, number]>)[e.key]
    if (!d) return
    e.preventDefault()
    set({ name_x: clamp(value.name_x + d[0]), name_y: clamp(value.name_y + d[1]) })
  }

  return (
    <div className="flex flex-col gap-4 rounded-md bg-paper p-4">
      <p className="leading-relaxed text-ink-soft">ไฟล์ PNG หรือ JPEG แนวนอน ขนาดไม่เกิน 1 MB ที่ยังไม่มีชื่อผู้รับ เว้นมุมขวาล่างไว้สำหรับคิวอาร์โค้ด</p>
      <label className="sr-only" htmlFor="cert-bg">อัปโหลดแบบเกียรติบัตร</label>
      <input id="cert-bg" ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
      <Button type="button" variant="secondary" loading={busy} onClick={() => input.current?.click()} className="w-fit">อัปโหลดแบบเกียรติบัตร</Button>
      {local && <p role="alert" className="leading-relaxed text-ink">{local}</p>}
      <FormError code={code} />
      {value && (
        <>
          <div role="group" aria-label="ตำแหน่งชื่อผู้รับ" tabIndex={0} onClick={click} onKeyDown={key}
            ref={(el) => { if (el?.clientWidth && el.clientWidth !== width) setWidth(el.clientWidth) }}
            className="relative aspect-[842/595] w-full cursor-crosshair overflow-hidden rounded-md border border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
            <img src={value.background_url} alt="" className="absolute inset-0 h-full w-full object-fill" />
            <span aria-hidden="true" className="pointer-events-none absolute -translate-x-1/2 -translate-y-[80%] whitespace-nowrap font-bold leading-none"
              style={{ left: `${value.name_x * 100}%`, top: `${value.name_y * 100}%`, fontSize: (value.name_size * width) / 842, color: value.name_color }}>
              {sampleName || 'ชื่อ-นามสกุลผู้รับ'}
            </span>
          </div>
          <p className="leading-relaxed text-ink-soft">คลิกบนภาพตรงที่ต้องการวางชื่อ หรือกดปุ่มลูกศรเพื่อเลื่อน</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="ขนาดตัวอักษร" type="number" min={16} max={72} value={String(value.name_size)}
              onChange={(e) => set({ name_size: Math.min(72, Math.max(16, Math.round(Number(e.target.value) || 36))) })} />
            <label className="flex flex-col gap-1">
              <span className="font-medium">สีตัวอักษร</span>
              <input type="color" value={value.name_color} onChange={(e) => set({ name_color: e.target.value })}
                className="h-12 w-24 rounded-md border border-field bg-paper" />
            </label>
          </div>
        </>
      )}
    </div>
  )
}
