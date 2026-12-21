import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { notifyResult } from '../../lib/notify'
import { removeSignature, uploadSignature } from '../../services/images'
import type { Institution } from '../../services/institutions'
import {
  DEFAULT_THRESHOLD, loadSource, MAX_SIGNATURE_BYTES, MAX_SOURCE_BYTES, THRESHOLD_MAX, THRESHOLD_MIN, toSignaturePng, type Pixels,
} from './signatureImage'

const CHECKER = 'bg-[repeating-conic-gradient(var(--color-surface-sunk)_0_25%,var(--color-paper)_0_50%)] bg-[length:16px_16px]'

/**
 * ลายเซ็นผู้ลงนาม (D-071): photo of a signature on paper → background removed here → PNG saved for the saved default signer.
 * Printed only when the certificate's signer name is exactly that signer (server rule in templateFields).
 */
export function SignatureField({ inst }: { inst: Institution }) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const sliderId = useId()
  const [src, setSrc] = useState<Pixels | null>(null)
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD)
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const signer = inst.default_signer_name
  const hasSignature = !!inst.default_signature_path

  // Re-clean whenever the photo or the slider changes; a newer run wins.
  useEffect(() => {
    if (!src) return
    let live = true
    void toSignaturePng(src, threshold).then((blob) => {
      if (!live) return
      setError(blob ? null : 'signature_empty')
      setPng(blob ? { blob, url: URL.createObjectURL(blob) } : null)
    })
    return () => { live = false }
  }, [src, threshold])
  useEffect(() => () => { if (png) URL.revokeObjectURL(png.url) }, [png])

  const refresh = () => qc.invalidateQueries({ queryKey: ['institution', inst.id] })
  const reset = () => { setSrc(null); setPng(null); setError(null); if (input.current) input.current.value = '' }

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setError('image_invalid')
    if (file.size > MAX_SOURCE_BYTES) return setError('image_too_large')
    try {
      setThreshold(DEFAULT_THRESHOLD)
      setSrc(await loadSource(file))
    } catch {
      setError('image_invalid')
    }
  }
  const save = async () => {
    if (!png) return
    if (png.blob.size > MAX_SIGNATURE_BYTES) return setError('signature_too_large')
    setBusy(true)
    const r = await uploadSignature(inst.id, png.blob)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    notifyResult(r, 'บันทึกลายเซ็นผู้ลงนามแล้ว')
    reset()
    await refresh()
  }
  const clear = async () => {
    setBusy(true)
    const r = notifyResult(await removeSignature(inst.id), 'ลบลายเซ็นผู้ลงนามแล้ว')
    setBusy(false)
    if (r.ok) await refresh()
  }

  if (!signer) {
    return (
      <div className="flex flex-col gap-1 border-t border-rule pt-4 leading-relaxed">
        <p className="font-medium">ลายเซ็นผู้ลงนาม</p>
        <p className="text-ink-soft">กรอกชื่อผู้ลงนามแล้วกด "บันทึกค่าเริ่มต้น" ก่อน จึงอัปโหลดลายเซ็นผู้ลงนามได้</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 border-t border-rule pt-4 leading-relaxed">
      <p className="font-medium">ลายเซ็นผู้ลงนาม</p>
      <p className="text-ink-soft">
        {hasSignature
          ? <>บันทึกแล้ว พิมพ์เหนือเส้นผู้ลงนามเมื่อชื่อผู้ลงนามบนเกียรติบัตรเป็น <span className="font-medium text-ink">{signer}</span> กด "ดูตัวอย่าง" เพื่อดูบนเกียรติบัตร</>
          : <>ยังไม่ได้ตั้ง ถ่ายรูปลายเซ็นของ <span className="font-medium text-ink">{signer}</span> บนกระดาษสีขาว ระบบจะลบพื้นหลังให้เหลือเฉพาะเส้นลายเซ็น</>}
      </p>
      <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="เลือกรูปลายเซ็นผู้ลงนาม"
        onChange={(e) => void pick(e.target.files?.[0])} />
      {src ? (
        <div className="flex flex-col gap-3">
          <div className={`flex min-h-32 items-center justify-center rounded-md border border-rule p-3 ${CHECKER}`}>
            {png
              ? <img src={png.url} alt="ลายเซ็นผู้ลงนามที่ลบพื้นหลังแล้ว" className="max-h-40 max-w-full object-contain" />
              : <span className="text-ink-soft">ไม่พบเส้นลายเซ็น</span>}
          </div>
          <label htmlFor={sliderId} className="flex flex-col gap-1">
            <span>ความเข้มของเส้น — เลื่อนไปทางขวาถ้าเส้นขาดหาย ไปทางซ้ายถ้ายังเห็นพื้นกระดาษ</span>
            <input id={sliderId} type="range" min={THRESHOLD_MIN} max={THRESHOLD_MAX} step={5} value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))} className="h-11 w-full accent-[var(--color-ink)]" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" loading={busy} disabled={!png} onClick={() => void save()}>บันทึกลายเซ็น</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={reset}>ยกเลิก</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {hasSignature ? 'เปลี่ยนลายเซ็น' : 'เลือกรูปลายเซ็น'}
          </Button>
          {hasSignature && <Button type="button" variant="secondary" loading={busy} onClick={() => void clear()}>ลบลายเซ็น</Button>}
        </div>
      )}
      <FormError code={error} />
    </div>
  )
}
