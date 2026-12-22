import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { CERT_TEMPLATES, previewCertificate } from '../../services/certificates'
import { previewError, TEMPLATE_LABEL, type TemplateChoice } from './templateChoice'
import { TemplateThumb } from './templateLook'

export type { TemplateChoice } from './templateChoice'

/**
 * "ให้ระบบสร้างเกียรติบัตร" (D-050): pick a แม่แบบเกียรติบัตร, optional ผู้ลงนาม, and a watermarked preview from the API
 * (same renderer as the real file, with the institution's name and logo).
 */
export function TemplatePicker({ instId, value, onChange, recipient, activity }: {
  instId: string; value: TemplateChoice; onChange: (v: TemplateChoice) => void; recipient: string; activity: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const set = (p: Partial<TemplateChoice>) => { onChange({ ...value, ...p }); setUrl(null) }
  const preview = async () => {
    setBusy(true)
    setError(null)
    const r = await previewCertificate({
      institution_id: instId, template: value.template,
      recipient_name: recipient.trim() || undefined, activity_name: activity.trim() || undefined,
      signer_name: value.signer_name.trim() || undefined, signer_title: value.signer_title.trim() || undefined,
    })
    setBusy(false)
    if (!r.ok) return setError(previewError(r.code))
    setUrl(URL.createObjectURL(r.data))
  }

  return (
    <div className="flex flex-col gap-4 rounded-md bg-paper p-4">
      <div role="radiogroup" aria-label="แม่แบบเกียรติบัตร" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CERT_TEMPLATES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={value.template === t} onClick={() => set({ template: t })}
            className="flex flex-col gap-2 rounded-md border border-rule bg-surface p-2 text-left transition-[border-color,box-shadow] duration-150 hover:border-ink aria-checked:border-ink aria-checked:shadow-[0_0_0_2px_var(--color-brand)]">
            <TemplateThumb t={t} />
            <span className="font-medium leading-snug">{TEMPLATE_LABEL[t].title}</span>
            <span className="leading-relaxed text-ink-soft">{TEMPLATE_LABEL[t].desc}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="ชื่อผู้ลงนาม (ไม่บังคับ)" maxLength={80} value={value.signer_name} onChange={(e) => set({ signer_name: e.target.value })} />
        <TextField label="ตำแหน่งผู้ลงนาม (ไม่บังคับ)" maxLength={80} value={value.signer_title} disabled={!value.signer_name.trim()}
          hint={value.signer_name.trim() ? undefined : 'กรอกชื่อผู้ลงนามก่อน'} onChange={(e) => set({ signer_title: e.target.value })} />
      </div>
      <p className="leading-relaxed text-ink-soft">โลโก้ของสถาบันจะแสดงบนเกียรติบัตรเมื่อตั้งไว้ที่หน้าข้อมูลสถาบัน ทุกแบบมีคิวอาร์โค้ดสำหรับตรวจสอบ</p>
      <Button type="button" variant="secondary" loading={busy} onClick={() => void preview()} className="w-fit">ดูตัวอย่าง</Button>
      <FormError code={error} />
      {url && (
        <iframe title="ตัวอย่างเกียรติบัตร" src={`${url}#toolbar=0&view=FitH`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />
      )}
    </div>
  )
}
