import { useEffect, useRef, useState } from 'react'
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
  const [busy, setBusy] = useState<'pick' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The remove button goes away with the picture, so its focus goes to the button beside it. After a failure it stays and keeps it (Button).
  const buttons = useRef<HTMLDivElement>(null)
  const removed = useRef(false)
  useEffect(() => {
    if (busy || !removed.current) return
    removed.current = false
    const at = document.activeElement
    if (at === document.body || buttons.current?.contains(at)) buttons.current?.querySelector('button')?.focus()
  }, [busy])

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setError('image_invalid')
    if (file.size > MAX_IMAGE_BYTES) return setError('image_too_large')
    setBusy('pick')
    const r = await uploadImage(target, file)
    setBusy(null)
    if (input.current) input.current.value = ''
    if (!r.ok) return setError(r.code)
    notifyResult(r, 'บันทึกรูปแล้ว')
    onChanged(r.data.url)
  }
  const clear = async () => {
    setBusy('remove')
    const r = await removeImage(target)
    removed.current = r.ok
    setBusy(null)
    notifyResult(r, 'ลบรูปแล้ว')
    if (r.ok) onChanged(null)
  }

  return (
    <div className="flex flex-wrap items-end gap-5">
      {/* Without a picture ProfileCover is a poster with its mark at the top left, as on the cards; here the mark stands alone, in the middle. */}
      <div className={`overflow-hidden rounded-lg border border-field [&>div]:items-center [&>div]:justify-center ${shape === 'portrait' ? 'aspect-[4/5] w-36' : 'aspect-square w-36'}`}>
        <ProfileCover name={name} image={current} fit={shape === 'square' ? 'contain' : 'cover'} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-medium">{label}</p>
        <p className="text-ink-soft">PNG หรือ JPG ไม่เกิน 2 MB แสดงบนหน้าแรกและหน้าสาธารณะ</p>
        <input ref={input} type="file" accept="image/png,image/jpeg" hidden aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
        <div ref={buttons} className="flex flex-wrap gap-2">
          <Button type="button" loading={busy === 'pick'} disabled={busy === 'remove'} onClick={() => input.current?.click()}>{current ? 'เปลี่ยนรูป' : 'เลือกรูป'}</Button>
          {current && <Button type="button" variant="secondary" loading={busy === 'remove'} disabled={busy === 'pick'} onClick={() => void clear()}>ลบรูป</Button>}
        </div>
        <FormError code={error} />
      </div>
    </div>
  )
}
