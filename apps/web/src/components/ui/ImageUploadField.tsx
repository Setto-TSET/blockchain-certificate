import { useRef, useState } from 'react'
import { notifyResult } from '../../lib/notify'
import { MAX_IMAGE_BYTES, removeImage, uploadImage, type ImageKind } from '../../services/images'
import { ProfileCover } from '../ProfileCover'
import { Button } from './Button'
import { FormError } from './FormError'

/** Photo / logo picker: preview, choose a PNG/JPEG ≤ 2 MB, or remove. Checked again on the server. */
export function ImageUploadField({ target, current, name, label, shape = 'portrait', onChanged }: {
  target: ImageKind; current: string | null | undefined; name: string; label: string; shape?: 'portrait' | 'square'; onChanged: (url: string | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setError('image_invalid')
    if (file.size > MAX_IMAGE_BYTES) return setError('image_too_large')
    setBusy(true)
    const r = await uploadImage(target, file)
    setBusy(false)
    if (input.current) input.current.value = ''
    if (!r.ok) return setError(r.code)
    notifyResult(r, 'บันทึกรูปแล้ว')
    onChanged(r.data.url)
  }
  const clear = async () => {
    setBusy(true)
    const r = await removeImage(target)
    setBusy(false)
    notifyResult(r, 'ลบรูปแล้ว')
    if (r.ok) onChanged(null)
  }

  return (
    <div className="flex flex-wrap items-end gap-5">
      <div className={`overflow-hidden rounded-lg border border-field ${shape === 'portrait' ? 'aspect-[4/5] w-36' : 'aspect-square w-36'}`}>
        <ProfileCover name={name} image={current} fit={shape === 'square' ? 'contain' : 'cover'} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-medium">{label}</p>
        <p className="text-ink-soft">PNG หรือ JPG ไม่เกิน 2 MB แสดงบนหน้าแรกและหน้าสาธารณะ</p>
        <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" loading={busy} onClick={() => input.current?.click()}>{current ? 'เปลี่ยนรูป' : 'เลือกรูป'}</Button>
          {current && <Button type="button" variant="secondary" disabled={busy} onClick={() => void clear()}>ลบรูป</Button>}
        </div>
        <FormError code={error} />
      </div>
    </div>
  )
}
