import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProfileHero, type HeroStat } from '../../components/ProfileHero'
import { StatusSeal } from '../../components/StatusSeal'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { PillTabs, type PillTab } from '../../components/ui/PillTabs'
import { StickyActions } from '../../components/ui/StickyActions'
import { TextField } from '../../components/ui/TextField'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { getInstitutionDashboard } from '../../services/dashboard'
import { getInstitution, updateInstitutionContact, type Institution } from '../../services/institutions'
import { validEmail, validFacebook, validWebsite } from './validation'
import { SkeletonPage } from '../../components/ui/Skeleton'

const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 py-2 text-base'
type InfoTab = 'info' | 'contact' | 'status'

/** /institution/:id/info — book fig 17 (layout D-075, as /me/profile D-068): header card + side tabs for the institution's
 * details, contact channels and verification status; one form, one save. */
export function InstitutionInfoPage() {
  const { instId = '' } = useParams()
  const q = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (q.isPending) return <SkeletonPage />
  if (q.isError || !q.data) return <FormError code={q.isError ? 'network_error' : 'not_found'} />
  return <InfoForm inst={q.data} />
}

/** Issued / revoked / members, as on ภาพรวม; '–' until loaded or when this member may not read them. */
export function institutionStats(d: { certs: { verified: number; revoked: number }; members: { active: number } } | undefined): HeroStat[] {
  return [
    { label: 'เกียรติบัตรที่มีผล', value: d?.certs.verified ?? '–', icon: { zone: 'me', path: 'documents' } },
    { label: 'ถูกเพิกถอน', value: d?.certs.revoked ?? '–', icon: { zone: 'institution', path: 'revoke' } },
    { label: 'สมาชิก', value: d?.members.active ?? '–', icon: { zone: 'institution', path: 'members' } },
  ]
}

/** Verification status with the seal, as on the old page; shared by the header card and the status tab. */
export function InstStatusLine({ status }: { status: Institution['status'] }) {
  return (
    <span className="inline-flex items-center gap-2">
      {status === 'approved' && <StatusSeal status="verified" size={28} stamp={false} />}
      <span className="text-lg">{INST_STATUS_LABEL[status]}</span>
    </span>
  )
}

function InfoForm({ inst }: { inst: Institution }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState(inst.contact_email ?? '')
  const [website, setWebsite] = useState(inst.website ?? '')
  const [facebook, setFacebook] = useState(inst.facebook_url ?? '')
  const [summary, setSummary] = useState(inst.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0) // D-078: bumps on each successful save to pulse the button
  const [tab, setTab] = useState<InfoTab>('info')
  const dash = useQuery({ queryKey: ['inst-dashboard', inst.id], queryFn: () => getInstitutionDashboard(inst.id) })
  const refresh = () => qc.invalidateQueries({ queryKey: ['institution', inst.id] })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    // The bad field may sit in another tab: open it so the message is next to the field.
    const bad = !validEmail(email) ? 'invalid_email' : !validFacebook(facebook) ? 'invalid_facebook' : !validWebsite(website) ? 'invalid_website' : null
    setError(bad)
    if (bad) return setTab(bad === 'invalid_email' ? 'info' : 'contact')
    setBusy(true)
    const r = notifyResult(
      await updateInstitutionContact(inst.id, { contact_email: email.trim(), website: website.trim(), facebook_url: facebook.trim(), description: summary.trim() }),
      'บันทึกข้อมูลสถาบันแล้ว',
    )
    setBusy(false)
    if (r.ok) { setSaved((n) => n + 1); await refresh() }
  }

  const tabs: PillTab<InfoTab>[] = [
    { key: 'info', label: 'ข้อมูลสถาบัน' },
    { key: 'contact', label: 'ช่องทางติดต่อ' },
    { key: 'status', label: 'สถานะการยืนยัน' },
  ]
  const panel = (key: InfoTab) => ({
    role: 'tabpanel', id: `inst-panel-${key}`, 'aria-labelledby': `inst-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    className: 'flex flex-col gap-4',
  }) as const

  return (
    <section className="flex flex-col gap-6">
      <ProfileHero logo name={inst.name} avatarUrl={inst.logo_url} status={<InstStatusLine status={inst.status} />}
        facts={[inst.address]} skills={[]}
        actions={inst.status === 'approved' ? <Link to={`/org/${inst.id}`} className="inline-flex min-h-11 items-center rounded-full border border-field px-4 font-medium transition-colors duration-150 hover:bg-brand">ดูหน้าที่ผู้อื่นเห็น</Link> : undefined}
        stats={institutionStats(dash.data)} />

      {/* noValidate: a field may sit in a hidden tab, where the browser could not show its message; save() checks instead. */}
      <form noValidate onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของข้อมูลสถาบัน" idPrefix="inst" tabs={tabs} value={tab} onChange={setTab} />
        <div className="flex flex-col gap-6 rounded-lg bg-paper p-4 shadow-card sm:p-6">
          <div {...panel('info')}>
            <h2 className="font-display text-xl">ข้อมูลสถาบัน</h2>
            <ImageUploadField target={{ kind: 'institution_logo', institution_id: inst.id }} current={inst.logo_url} name={inst.name}
              label="โลโก้สถาบัน" shape="square" onChanged={() => void refresh()} />
            <dl className="flex flex-col gap-3">
              <div><dt className="font-medium">ชื่อสถาบัน</dt><dd className="text-lg">{inst.name}</dd></div>
              <div><dt className="font-medium">ที่อยู่</dt><dd>{inst.address}</dd></div>
            </dl>
            <p className="text-ink-soft">ชื่อและที่อยู่แสดงบนเกียรติบัตร หากต้องการแก้ไขให้ติดต่อเจ้าหน้าที่ระบบ</p>
            <TextField label="อีเมล" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <div className="flex flex-col gap-1">
              <label htmlFor="inst-summary" className="font-medium">ข้อมูลสถาบันโดยสรุป</label>
              <textarea id="inst-summary" className={fieldClass} rows={5} maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)}
                placeholder="แนะนำสถาบัน หลักสูตร หรือกิจกรรมที่ออกเกียรติบัตร" />
              <span className="text-ink-soft tabular">{summary.length}/1000</span>
            </div>
          </div>

          <div {...panel('contact')}>
            <h2 className="font-display text-xl">ช่องทางติดต่อ</h2>
            <TextField label="Facebook (ไม่บังคับ)" type="url" inputMode="url" hint="เช่น https://www.facebook.com/ชื่อเพจ" value={facebook} onChange={(e) => setFacebook(e.target.value)} />
            <TextField label="เว็บไซต์ (ไม่บังคับ)" type="url" inputMode="url" hint="เช่น https://www.example.ac.th" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>

          <div {...panel('status')}>
            <h2 className="font-display text-xl">สถานะการยืนยัน</h2>
            <InstStatusLine status={inst.status} />
            <p className="text-ink-soft">เจ้าหน้าที่ระบบเป็นผู้ยืนยันสถานะ สถาบันที่ยืนยันแล้วจึงออกเกียรติบัตรได้</p>
          </div>

          <FormError code={error} />
          <StickyActions className="md:justify-end">
            <Button type="submit" loading={busy} pulse={saved}>บันทึก</Button>
          </StickyActions>
        </div>
      </form>
    </section>
  )
}
