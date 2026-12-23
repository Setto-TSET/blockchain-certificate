import { copyText } from '../../lib/clipboard'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { StickyActions } from '../../components/ui/StickyActions'
import { PillTabs, type PillTab } from '../../components/ui/PillTabs'
import { ProfileHero, STAT_ICON } from '../../components/ProfileHero'
import { TextField } from '../../components/ui/TextField'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { PRIVACY_FIELDS, privacyOf, type Privacy } from '../../lib/privacy'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { newShareSlug, updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { useAuth } from '../auth/useAuth'
import { parseSkills } from './skills'
import { SkeletonForm } from '../../components/ui/Skeleton'

const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
type Visibility = Profile['visibility']
type ProfileTab = 'personal' | 'work' | 'privacy' | 'files'

export function ProfilePage() {
  const { profile } = useAuth()
  if (!profile) return <SkeletonForm />
  return <ProfileForm profile={profile} />
}

/** /me/profile — book fig 25 (layout D-068): header card + side tabs for personal, education, privacy and uploaded files; one form, one save. */
function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    first_name: profile.first_name ?? '', last_name: profile.last_name ?? '', address: profile.address ?? '', phone: profile.phone ?? '',
    bio: profile.bio ?? '', skills: (profile.skills ?? []).join(', '), university: profile.university ?? '', position: profile.position ?? '',
    education_level: profile.education_level ?? 'higher',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0) // D-078: bumps on each successful save to pulse the button
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const files = useQuery({ queryKey: ['portfolio', profile.id], queryFn: () => listPortfolio(profile.id) })
  const certs = useQuery({ queryKey: ['received', profile.id], queryFn: () => listReceived(profile.id) })
  const [tab, setTab] = useState<ProfileTab>('personal')
  const staff = profile.role === 'platform_admin' || profile.role === 'super_admin'
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-bundle'] })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    // The bad field may be in another tab: open its tab so the message sits next to it.
    if (!f.first_name.trim() || !f.last_name.trim()) { setTab('personal'); return setError('name_required') }
    if (f.phone.trim() && !/^[0-9+\-\s]{6,20}$/.test(f.phone.trim())) { setTab('personal'); return setError('invalid_phone') }
    setError(null)
    setBusy(true)
    const r = notifyResult(await updateProfile(profile.id, {
      first_name: f.first_name.trim(), last_name: f.last_name.trim(), address: f.address.trim() || null, phone: f.phone.trim() || null,
      bio: f.bio.trim() || null, skills: parseSkills(f.skills), university: f.university.trim() || null,
      ...(profile.role === 'learner' ? { education_level: f.education_level } : {}),
      ...(profile.role === 'educator' || staff ? { position: f.position.trim() || null } : {}),
    }), 'บันทึกข้อมูลส่วนตัวแล้ว')
    setBusy(false)
    if (r.ok) { setSaved((n) => n + 1); await refresh() }
  }

  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  const skills = profile.skills ?? []
  const facts = [profile.position, profile.university].filter((v): v is string => Boolean(v))
  const tabs: PillTab<ProfileTab>[] = [
    { key: 'personal', label: 'ข้อมูลส่วนตัว' },
    { key: 'work', label: staff ? 'ข้อมูลการทำงาน' : 'ข้อมูลการศึกษา' },
    { key: 'privacy', label: 'ความเป็นส่วนตัว' },
    { key: 'files', label: 'ไฟล์ที่อัปโหลด' },
  ]
  const panel = (key: ProfileTab) => ({
    role: 'tabpanel', id: `profile-panel-${key}`, 'aria-labelledby': `profile-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    className: 'flex flex-col gap-4',
  }) as const

  return (
    <section className="flex flex-col gap-6">
      {/* D-068: same header card as the public portfolio, so the owner sees what visitors see. */}
      <ProfileHero name={name} avatarUrl={profile.avatar_url}
        status={<VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} />}
        facts={facts} skills={skills}
        actions={<Button type="button" variant="secondary" onClick={() => setPreviewOpen(true)}>แชร์โปรไฟล์</Button>}
        stats={[
          { label: 'เกียรติบัตร', value: certs.data?.length ?? '–', icon: STAT_ICON.certs },
          { label: 'ผลงาน', value: files.data?.length ?? '–', icon: STAT_ICON.files },
          { label: 'ทักษะ', value: skills.length, icon: STAT_ICON.skills },
        ]} />

      {/* noValidate: a required field may sit in a hidden tab, where the browser could not show its message; save() checks instead. */}
      <form noValidate onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของข้อมูลส่วนตัว" idPrefix="profile" tabs={tabs} value={tab} onChange={setTab} />
        <div className="flex flex-col gap-6 rounded-lg bg-paper p-4 shadow-card sm:p-6">
          <div {...panel('personal')}>
            <h2 className="font-display text-xl">ข้อมูลส่วนตัว</h2>
            {/* D-040: photo shown on the home cards and the public portfolio */}
            <ImageUploadField target={{ kind: 'avatar' }} current={profile.avatar_url} name={name}
              label="รูปโปรไฟล์" onChanged={() => void refresh()} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="ชื่อ" autoComplete="given-name" value={f.first_name} onChange={(e) => set({ first_name: e.target.value })} required maxLength={100} />
              <TextField label="นามสกุล" autoComplete="family-name" value={f.last_name} onChange={(e) => set({ last_name: e.target.value })} required maxLength={100} />
            </div>
            <TextField label="ที่อยู่ (ไม่บังคับ)" autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={500} />
            <TextField label="เบอร์โทรศัพท์ (ไม่บังคับ)" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={20} />
            <TextField label="อีเมล" type="email" value={profile.email} readOnly hint="อีเมลใช้เข้าสู่ระบบ ไม่แสดงให้ผู้อื่นเห็น" />
            <label className="flex flex-col gap-1">
              <span className="font-medium">ข้อมูลส่วนตัวโดยสรุป (ไม่บังคับ)</span>
              <textarea className={`${fieldClass} py-2`} rows={4} maxLength={1000} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />
            </label>
          </div>

          <div {...panel('work')}>
            <h2 className="font-display text-xl">{staff ? 'ข้อมูลการทำงาน' : 'ข้อมูลการศึกษา'}</h2>
            <TextField label={staff ? 'หน่วยงาน' : 'สถานศึกษา'} autoComplete="organization" value={f.university} onChange={(e) => set({ university: e.target.value })} maxLength={200} />
            {profile.role === 'learner' && (
              <label className="flex flex-col gap-1">
                <span className="font-medium">กำลังศึกษา</span>
                <select className={fieldClass} value={f.education_level} onChange={(e) => set({ education_level: e.target.value as typeof f.education_level })}>
                  <option value="secondary">มัธยมศึกษา</option>
                  <option value="higher">อุดมศึกษา</option>
                  <option value="other">อื่น ๆ</option>
                </select>
              </label>
            )}
            {(profile.role === 'educator' || staff) && (
              <TextField label="ตำแหน่ง" value={f.position} onChange={(e) => set({ position: e.target.value })} maxLength={100} />
            )}
            <TextField label="ทักษะ (ไม่บังคับ)" hint="คั่นแต่ละทักษะด้วยเครื่องหมายจุลภาค เช่น การเขียนโปรแกรม, ภาษาอังกฤษ (สูงสุด 20 ทักษะ)" value={f.skills} onChange={(e) => set({ skills: e.target.value })} />
          </div>

          <div {...panel('privacy')}>
            <h2 className="font-display text-xl">ความเป็นส่วนตัว</h2>
            <button type="button" onClick={() => setPrivacyOpen(true)}
              className="group flex min-h-12 items-center justify-between gap-3 rounded-full border border-field bg-paper px-4 text-left font-medium transition-colors duration-150 hover:bg-brand">
              <span>ระดับการเปิดเผยโปรไฟล์: {VISIBILITY_LABEL[profile.visibility]}</span>
              <span aria-hidden="true" className="transition-transform duration-200 ease-out group-hover:translate-x-1">→</span>
            </button>
          </div>

          <div {...panel('files')}>
            <h2 className="font-display text-xl">รายชื่อไฟล์ที่อัปโหลด</h2>
            {files.data && files.data.length === 0 && <p className="text-ink-soft">ยังไม่มีไฟล์ที่อัปโหลด</p>}
            <ul className="flex flex-col gap-1">
              {(files.data ?? []).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 rounded-md bg-paper px-3 py-2">
                  <span className="min-w-0 truncate">{i.title}</span>
                  <span className="shrink-0 text-ink-soft">{i.mime_type === 'application/pdf' ? 'PDF' : 'รูปภาพ'}</span>
                </li>
              ))}
            </ul>
          </div>

          <FormError code={error} />
          <StickyActions className="md:justify-end">
            <Button type="submit" loading={busy} pulse={saved}>บันทึก</Button>
          </StickyActions>
        </div>
      </form>

      <PrivacyDialog open={privacyOpen} profile={profile} onClose={() => setPrivacyOpen(false)} onSaved={async () => { setPrivacyOpen(false); await refresh() }} />
      <SharePreviewDialog open={previewOpen} profile={profile} onClose={() => setPreviewOpen(false)} onChangePrivacy={() => { setPreviewOpen(false); setPrivacyOpen(true) }} />
    </section>
  )
}

/** What others see, given the privacy choices (book figs 26–27). */
function PublicPreview({ profile, privacy }: { profile: Profile; privacy: Privacy }) {
  const name = privacy.name ? `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() : 'ไม่เปิดเผยชื่อ'
  const lines = [
    privacy.education && profile.university,
    privacy.address && profile.address,
    privacy.phone && profile.phone,
    privacy.email && profile.email,
  ].filter((v): v is string => typeof v === 'string' && v !== '')
  return (
    <div className="flex flex-col gap-3 on-dark rounded-lg bg-deep p-5 text-on-dark">
      <span className="block size-24 overflow-hidden rounded-full border-2 border-on-dark"><ProfileCover small name={name} image={profile.avatar_url} /></span>
      <p className="font-display text-xl">{name}</p>
      {lines.map((l) => <p key={l}>{l}</p>)}
      <VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} tone="dark" />
    </div>
  )
}

function PrivacyDialog({ open, profile, onClose, onSaved }: { open: boolean; profile: Profile; onClose: () => void; onSaved: () => Promise<void> }) {
  const [choice, setChoice] = useState<Visibility>(profile.visibility)
  const [privacy, setPrivacy] = useState<Privacy>(() => privacyOf(profile.privacy))
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const changedFields = JSON.stringify(privacy) !== JSON.stringify(privacyOf(profile.privacy))
    const fields = changedFields ? { privacy } : {}
    // A shareable choice needs a link; keep an existing slug so links already sent keep working.
    const needsSlug = choice !== 'private' && !profile.share_slug
    let r = await updateProfile(profile.id, { visibility: choice, ...fields, ...(needsSlug ? { share_slug: newShareSlug() } : {}) })
    if (!r.ok && r.code === 'conflict' && needsSlug) r = await updateProfile(profile.id, { visibility: choice, ...fields, share_slug: newShareSlug() })
    setBusy(false)
    notifyResult(r, 'บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว')
    if (r.ok) await onSaved()
  }

  return (
    <Dialog open={open} title="ตั้งค่าความเป็นส่วนตัว" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        <PublicPreview profile={profile} privacy={privacy} />
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">ข้อมูลที่ผู้อื่นเห็น</legend>
          {PRIVACY_FIELDS.map(({ key, label }) => (
            <label key={key} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="size-5 accent-ink" checked={privacy[key]} onChange={(e) => setPrivacy((p) => ({ ...p, [key]: e.target.checked }))} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 font-medium">ระดับการเปิดเผยโปรไฟล์</legend>
          {(['public', 'link_only', 'private'] as const).map((v) => (
            <label key={v} className="flex min-h-11 items-start gap-3">
              <input type="radio" name="visibility" className="mt-1 h-5 w-5" checked={choice === v} onChange={() => setChoice(v)}
                aria-label={VISIBILITY_LABEL[v]} aria-describedby={`vis-hint-${v}`} />
              <span><strong>{VISIBILITY_LABEL[v]}</strong><br /><span id={`vis-hint-${v}`} className="text-ink-soft">{VISIBILITY_HINT[v]}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={busy}>บันทึก</Button>
          <Button type="button" variant="secondary" onClick={onClose}>ย้อนกลับ</Button>
        </div>
      </form>
    </Dialog>
  )
}

function SharePreviewDialog({ open, profile, onClose, onChangePrivacy }: { open: boolean; profile: Profile; onClose: () => void; onChangePrivacy: () => void }) {
  const link = profile.share_slug ? `${window.location.origin}/p/${profile.share_slug}` : null
  const shareable = link !== null && profile.visibility !== 'private'
  const copy = () => {
    if (!link) return
    void copyText(link).then((ok) => notifyResult(ok ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, 'คัดลอกลิงก์สำเร็จ'))
  }
  return (
    <Dialog open={open} title="ตัวอย่างโปรไฟล์ที่ผู้อื่นเห็น" onClose={onClose}>
      <PublicPreview profile={profile} privacy={privacyOf(profile.privacy)} />
      {shareable
        ? <p className="text-ink-soft">ผู้ที่ได้รับลิงก์จะเห็นข้อมูลตามตัวอย่างนี้ พร้อมเกียรติบัตรและผลงานที่คุณเปิดให้แสดง</p>
        : <p>โปรไฟล์ของคุณตั้งเป็น “{VISIBILITY_LABEL.private}” อยู่ ต้องเปลี่ยนระดับการเปิดเผยก่อนจึงแชร์ได้</p>}
      <div className="flex flex-wrap gap-3">
        {shareable ? <Button onClick={copy}>แชร์</Button> : <Button onClick={onChangePrivacy}>ตั้งค่าความเป็นส่วนตัว</Button>}
        <Button variant="secondary" onClick={onClose}>ปิด</Button>
      </div>
    </Dialog>
  )
}

const VISIBILITY_HINT: Record<Visibility, string> = {
  public: 'สาธารณะ: ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้',
  link_only: 'จำกัด: เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้',
  private: 'ส่วนตัว: มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้',
}
