import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { CopyLabel, useCopied } from '../lib/useCopied'
import { Button } from './ui/Button'

/** Link + QR + copy + device share sheet (LINE, Facebook… via the Web Share API when the browser has it). */
export function ShareBox({ url, title }: { url: string; title: string }) {
  const [qr, setQr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    // Dark on white in both themes, with a quiet zone (scannable in print and on screen); colours come from the tokens.
    const css = getComputedStyle(document.documentElement)
    const ink = css.getPropertyValue('--deep').trim() || 'black'
    const paper = css.getPropertyValue('--on-dark').trim() || 'white'
    void QRCode.toDataURL(url, { margin: 2, width: 512, color: { dark: ink, light: paper } }).then((d) => { if (alive) setQr(d) }, () => undefined)
    return () => { alive = false }
  }, [url])

  const { copied, copy } = useCopied(url, 'คัดลอกลิงก์แล้ว')
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const share = async () => {
    try { await navigator.share({ title, url }) } catch { /* the user closed the share sheet */ }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="grid size-40 shrink-0 place-items-center overflow-hidden rounded-md border border-field bg-paper">
        {qr ? <img src={qr} alt={`คิวอาร์โค้ดของลิงก์ ${title}`} className="size-full" /> : <span className="text-ink-soft">กำลังสร้าง…</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-medium">ลิงก์</span>
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-h-12 w-full rounded-md border border-field bg-surface px-4 font-mono text-sm" />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void copy()}><CopyLabel copied={copied}>คัดลอกลิงก์</CopyLabel></Button>
          {canShare && <Button type="button" variant="secondary" onClick={() => void share()}>แชร์ไปแอปอื่น</Button>}
          {qr && <a href={qr} download={`qr-${title}.png`} className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">ดาวน์โหลดคิวอาร์โค้ด</a>}
        </div>
      </div>
    </div>
  )
}
