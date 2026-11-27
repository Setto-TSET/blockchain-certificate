import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { getInstitution, updateInstitutionContact, type Institution } from '../../services/institutions'
import { validEmail, validWebsite } from './validation'

export function InstitutionInfoPage() {
  const { instId = '' } = useParams()
  const q = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (q.isPending) return <p>กำลังโหลด…</p>
  if (q.isError || !q.data) return <FormError code={q.isError ? 'network_error' : 'not_found'} />
  return <InfoForm inst={q.data} />
}

function InfoForm({ inst }: { inst: Institution }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState(inst.contact_email ?? '')
  const [website, setWebsite] = useState(inst.website ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const bad = !validEmail(email) ? 'invalid_email' : !validWebsite(website) ? 'invalid_website' : null
    setError(bad)
    if (bad) return
    setBusy(true)
    const r = notifyResult(await updateInstitutionContact(inst.id, { contact_email: email.trim(), website: website.trim() }), 'บันทึกข้อมูลสถาบันแล้ว')
    setBusy(false)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['institution', inst.id] })
  }

  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl">ข้อมูลสถาบัน</h1>
      <ImageUploadField
        target={{ kind: 'institution_logo', institution_id: inst.id }}
        current={inst.logo_url}
        name={inst.name}
        label="โลโก้สถาบัน"
        shape="square"
        onChanged={() => void qc.invalidateQueries({ queryKey: ['institution', inst.id] })}
      />
      <dl className="grid gap-2 rounded-lg bg-surface p-4 shadow-card sm:grid-cols-[10rem_1fr]">
        <dt className="font-medium">ชื่อสถาบัน</dt><dd>{inst.name}</dd>
        <dt className="font-medium">ที่อยู่</dt><dd>{inst.address}</dd>
        <dt className="font-medium">สถานะ</dt><dd>{INST_STATUS_LABEL[inst.status]}</dd>
      </dl>
      <p className="text-ink-soft">ชื่อและที่อยู่สถาบันแก้เองไม่ได้ เพราะแสดงบนเกียรติบัตร หากต้องการแก้ไขให้ติดต่อเจ้าหน้าที่ระบบ</p>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <TextField label="อีเมลติดต่อ" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="เว็บไซต์ (ไม่บังคับ)" type="url" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <FormError code={error} />
        <Button type="submit" loading={busy} className="w-fit">บันทึก</Button>
      </form>
    </section>
  )
}
