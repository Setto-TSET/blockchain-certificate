import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { notifyResult } from '../../lib/notify'
import { CERT_TEMPLATES, previewCertificate, type CertTemplate } from '../../services/certificates'
import { getInstitution, saveTemplateDefaults, type Institution } from '../../services/institutions'
import { SignatureField } from './SignatureField'
import { initialChoice, isCertTemplate, previewError, TEMPLATE_LABEL, type TemplateChoice } from './templateChoice'
import { TemplateThumb } from './templateLook'

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'

/**
 * /institution/:id/info?tab=templates (owner/admin): the 4 ready-made แม่แบบเกียรติบัตร with a real server preview, and the
 * institution's ค่าเริ่มต้น (template + ผู้ลงนาม) that pre-fill แม่แบบสำเร็จรูป on the issue page.
 */
export function TemplatesPage() {
  const { instId = '' } = useParams()
  const q = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="แม่แบบเกียรติบัตร"
        lead="เลือกแม่แบบเกียรติบัตรและผู้ลงนามที่ใช้ประจำ ระบบจะเลือกไว้ให้ทุกครั้งที่ออกเกียรติบัตรด้วยแม่แบบสำเร็จรูป ผู้ออกเกียรติบัตรยังเปลี่ยนได้ทุกใบ" />
      {q.isPending
        ? <SkeletonCards framed aspect="aspect-[842/595]" gridClass={GRID} />
        : q.isError || !q.data
          ? <FormError code={q.isError ? 'network_error' : 'not_found'} />
          : <TemplatesForm inst={q.data} />}
    </section>
  )
}

function TemplatesForm({ inst }: { inst: Institution }) {
  const qc = useQueryClient()
  const saved = isCertTemplate(inst.default_template) ? inst.default_template : null
  const [value, setValue] = useState<TemplateChoice>(() => initialChoice(inst))
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<{ t: CertTemplate; url: string } | null>(null)
  const [loading, setLoading] = useState<CertTemplate | null>(null)
  const [previewErr, setPreviewErr] = useState<string | null>(null)
  // A new preview (or leaving the page) frees the previous PDF blob.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])

  const set = (p: Partial<TemplateChoice>) => setValue((v) => ({ ...v, ...p }))
  const signer = value.signer_name.trim()

  const showPreview = async (t: CertTemplate) => {
    setLoading(t)
    setPreviewErr(null)
    const r = await previewCertificate({
      institution_id: inst.id, template: t,
      signer_name: signer || undefined, signer_title: signer ? value.signer_title.trim() || undefined : undefined,
    })
    setLoading(null)
    if (!r.ok) return setPreviewErr(previewError(r.code))
    setPreview({ t, url: URL.createObjectURL(r.data) })
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await saveTemplateDefaults(inst.id, {
      default_template: value.template,
      default_signer_name: signer || null,
      default_signer_title: signer ? value.signer_title.trim() || null : null,
    })
    const r = notifyResult(res, res.ok && res.data.signature_removed ? 'บันทึกค่าเริ่มต้นแล้ว และลบลายเซ็นผู้ลงนามเดิมแล้ว' : 'บันทึกค่าเริ่มต้นแล้ว')
    setBusy(false)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['institution', inst.id] })
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-6">
      <div role="radiogroup" aria-label="แม่แบบเกียรติบัตร" className={GRID}>
        {CERT_TEMPLATES.map((t) => (
          <div key={t} className="flex flex-col gap-3 rounded-lg bg-paper p-3 shadow-card">
            <button type="button" role="radio" aria-checked={value.template === t} onClick={() => set({ template: t })}
              className="flex flex-col gap-2 rounded-md border border-rule bg-paper p-2 text-left transition-[border-color,box-shadow] duration-150 hover:border-ink aria-checked:border-ink aria-checked:shadow-[0_0_0_2px_var(--color-brand)]">
              <TemplateThumb t={t} />
              <span className="flex flex-wrap items-center gap-2 font-medium leading-snug">
                {TEMPLATE_LABEL[t].title}
                {saved === t && <span className="rounded-sm bg-primary px-2 text-on-primary">ค่าเริ่มต้น</span>}
              </span>
              <span className="leading-relaxed text-ink-soft">{TEMPLATE_LABEL[t].desc}</span>
            </button>
            <Button type="button" variant="secondary" loading={loading === t} disabled={loading !== null && loading !== t}
              aria-label={`ดูตัวอย่าง แบบ${TEMPLATE_LABEL[t].title}`} onClick={() => void showPreview(t)}>
              ดูตัวอย่าง
            </Button>
          </div>
        ))}
      </div>

      <FormError code={previewErr} />
      {preview && (
        <div className="flex flex-col gap-3 rounded-lg bg-paper p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium">ตัวอย่างแบบ{TEMPLATE_LABEL[preview.t].title}</h2>
            <Button type="button" variant="secondary" onClick={() => setPreview(null)}>ปิดตัวอย่าง</Button>
          </div>
          <iframe title="ตัวอย่างเกียรติบัตร" src={`${preview.url}#toolbar=0&view=FitH`} className="aspect-[842/595] w-full rounded-md border border-rule bg-paper" />
          <p className="leading-relaxed text-ink-soft">ตัวอย่างมีลายน้ำและไม่ถูกบันทึก ชื่อผู้รับและชื่อกิจกรรมเป็นข้อความตัวอย่าง</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 rounded-lg bg-paper p-6 shadow-card lg:grid-cols-[1fr_minmax(0,22rem)]">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-lg font-medium">ผู้ลงนาม</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="ชื่อผู้ลงนาม (ไม่บังคับ)" maxLength={80} value={value.signer_name} onChange={(e) => set({ signer_name: e.target.value })} />
            <TextField label="ตำแหน่งผู้ลงนาม (ไม่บังคับ)" maxLength={80} value={value.signer_title} disabled={!signer}
              hint={signer ? undefined : 'กรอกชื่อผู้ลงนามก่อน'} onChange={(e) => set({ signer_title: e.target.value })} />
          </div>
          {inst.default_signature_path && signer !== (inst.default_signer_name ?? '') && (
            <p role="status" className="rounded-md border border-amber bg-paper p-3 leading-relaxed">
              ถ้าบันทึกชื่อผู้ลงนามใหม่ ลายเซ็นผู้ลงนามที่บันทึกไว้จะถูกลบ เพราะลายเซ็นเป็นของ {inst.default_signer_name} ต้องอัปโหลดลายเซ็นของผู้ลงนามคนใหม่อีกครั้ง
            </p>
          )}
          <p className="leading-relaxed text-ink-soft">
            แม่แบบที่เลือก: <span className="font-medium text-ink">{TEMPLATE_LABEL[value.template].title}</span> — กด "ดูตัวอย่าง" เพื่อดูพร้อมชื่อผู้ลงนามนี้
          </p>
          <Button type="submit" loading={busy} className="w-fit">บันทึกค่าเริ่มต้น</Button>
          <SignatureField inst={inst} />
        </fieldset>
        <div className="flex flex-col gap-3 leading-relaxed">
          <p>
            <span className="font-medium">โลโก้สถาบัน</span>{' '}
            {inst.logo_url ? 'แสดงบนเกียรติบัตรทุกแบบ' : 'ยังไม่ได้ตั้ง เกียรติบัตรจะไม่มีโลโก้'} ตั้งหรือเปลี่ยนโลโก้ได้ที่หน้า{' '}
            <Link to="../info" relative="path" replace className="font-medium underline">ข้อมูลสถาบัน</Link>
          </p>
          <p className="text-ink-soft">ทุกแบบมีคิวอาร์โค้ดสำหรับตรวจสอบเกียรติบัตร</p>
          <p className="text-ink-soft">เวอร์ชันนี้ใช้แม่แบบสำเร็จรูป 4 แบบนี้เท่านั้น ยังออกแบบแม่แบบเองไม่ได้ เช่น อัปโหลดภาพพื้นหลังหรือลากวางตำแหน่งข้อความ</p>
        </div>
      </div>
    </form>
  )
}
