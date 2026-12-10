import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { StatusSeal } from '../../components/StatusSeal'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { PageHeader } from '../../components/ui/PageHeader'
import { TextField } from '../../components/ui/TextField'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { getInstitution, updateInstitutionContact, type Institution } from '../../services/institutions'
import { validEmail, validFacebook, validWebsite } from './validation'
import { SkeletonPage } from '../../components/ui/Skeleton'

const fieldClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 py-2 text-base'

/** /institution/:id/info — book fig 17: logo, name, email, address, summary, Facebook, website, verification status. */
export function InstitutionInfoPage() {
  const { instId = '' } = useParams()
  const q = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (q.isPending) return <SkeletonPage />
  if (q.isError || !q.data) return <FormError code={q.isError ? 'network_error' : 'not_found'} />
  return <InfoForm inst={q.data} />
}

function InfoForm({ inst }: { inst: Institution }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState(inst.contact_email ?? '')
  const [website, setWebsite] = useState(inst.website ?? '')
  const [facebook, setFacebook] = useState(inst.facebook_url ?? '')
  const [summary, setSummary] = useState(inst.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['institution', inst.id] })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const bad = !validEmail(email) ? 'invalid_email' : !validFacebook(facebook) ? 'invalid_facebook' : !validWebsite(website) ? 'invalid_website' : null
    setError(bad)
    if (bad) return
    setBusy(true)
    const r = notifyResult(
      await updateInstitutionContact(inst.id, { contact_email: email.trim(), website: website.trim(), facebook_url: facebook.trim(), description: summary.trim() }),
      'บันทึกข้อมูลสถาบันแล้ว',
    )
    setBusy(false)
    if (r.ok) await refresh()
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ข้อมูลสถาบัน" />
      <form onSubmit={(e) => void save(e)} className="grid gap-8 rounded-lg bg-surface p-6 shadow-card lg:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="flex flex-col gap-4">
          <ImageUploadField target={{ kind: 'institution_logo', institution_id: inst.id }} current={inst.logo_url} name={inst.name}
            label="โลโก้สถาบัน" shape="square" onChanged={() => void refresh()} />
          <dl className="flex flex-col gap-3">
            <div><dt className="font-medium">ชื่อสถาบัน</dt><dd className="text-lg">{inst.name}</dd></div>
            <div><dt className="font-medium">ที่อยู่</dt><dd>{inst.address}</dd></div>
          </dl>
          <p className="text-ink-soft">ชื่อและที่อยู่แสดงบนเกียรติบัตร หากต้องการแก้ไขให้ติดต่อเจ้าหน้าที่ระบบ</p>
          <TextField label="อีเมล" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inst-summary" className="font-medium">ข้อมูลสถาบันโดยสรุป</label>
            <textarea id="inst-summary" className={fieldClass} rows={5} maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)}
              placeholder="แนะนำสถาบัน หลักสูตร หรือกิจกรรมที่ออกเกียรติบัตร" />
            <span className="text-ink-soft tabular">{summary.length}/1000</span>
          </div>
          <TextField label="Facebook (ไม่บังคับ)" type="url" inputMode="url" hint="เช่น https://www.facebook.com/ชื่อเพจ" value={facebook} onChange={(e) => setFacebook(e.target.value)} />
          <TextField label="เว็บไซต์ (ไม่บังคับ)" type="url" inputMode="url" hint="เช่น https://www.example.ac.th" value={website} onChange={(e) => setWebsite(e.target.value)} />
          <div className="flex flex-col gap-1">
            <span className="font-medium">สถานะการยืนยัน</span>
            <span className="inline-flex items-center gap-2">
              {inst.status === 'approved' && <StatusSeal status="verified" size={28} stamp={false} />}
              <span className="text-lg">{INST_STATUS_LABEL[inst.status]}</span>
            </span>
          </div>
          <FormError code={error} />
          <Button type="submit" loading={busy} className="w-fit self-end">บันทึก</Button>
        </div>
      </form>
    </section>
  )
}
