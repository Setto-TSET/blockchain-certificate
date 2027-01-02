import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { ProfileCover } from '../../components/ProfileCover'
import { ProfileHero, STAT_ICON } from '../../components/ProfileHero'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { LoadError } from '../../components/ui/LoadError'
import { PillTabs, type PillTab } from '../../components/ui/PillTabs'
import { SkeletonForm, SkeletonRows } from '../../components/ui/Skeleton'
import { StickyActions } from '../../components/ui/StickyActions'
import { TextField } from '../../components/ui/TextField'
import { EDUCATION_LEVEL_LABEL, VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { PRIVACY_FIELDS, privacyOf, type Privacy } from '../../lib/privacy'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { updateProfile, type ProfilePatch } from '../../services/profile'
import type { Profile } from '../auth/session'
import { useAuth } from '../auth/useAuth'
import { docsOf } from './docs'
import { FolderShareDialog } from './ShareDialogs'
import { saveWithNewLink } from './shareSlug'
import { parseSkills } from './skills'

const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
type ProfileTab = 'personal' | 'work' | 'privacy' | 'files'
type FieldErrors = { first_name?: string; last_name?: string; phone?: string }
const FIELD_ID = { first_name: 'profile-first', last_name: 'profile-last', phone: 'profile-phone' } as const

const VISIBILITY_HINT: Record<Profile['visibility'], string> = {
  public: 'ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้',
  link_only: 'เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้',
  private: 'มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้',
}

const isStaff = (p: Profile) => p.role === 'platform_admin' || p.role === 'super_admin'
const valuesOf = (p: Profile) => ({
  first_name: p.first_name ?? '', last_name: p.last_name ?? '', address: p.address ?? '', phone: p.phone ?? '',
  bio: p.bio ?? '', skills: (p.skills ?? []).join(', '), university: p.university ?? '', position: p.position ?? '',
  education_level: (p.education_level ?? '') as NonNullable<Profile['education_level']> | '',
})
type Values = ReturnType<typeof valuesOf>

const patchOf = (f: Values, p: Profile): ProfilePatch => ({
  first_name: f.first_name.trim(), last_name: f.last_name.trim(), address: f.address.trim() || null, phone: f.phone.trim() || null,
  bio: f.bio.trim() || null, skills: parseSkills(f.skills), university: f.university.trim() || null,
  ...(p.role === 'learner' ? { education_level: f.education_level || null } : {}),
  ...(p.role === 'educator' || isStaff(p) ? { position: f.position.trim() || null } : {}),
})
/** Only what differs from the saved profile: saving a name must not bring back an older value saved in another tab. */
function changesOf(f: Values, p: Profile): ProfilePatch {
  const before = patchOf(valuesOf(p), p)
  return Object.fromEntries(Object.entries(patchOf(f, p)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof ProfilePatch])))
}

/** The form after the profile changed elsewhere: what was not edited here takes the new values, what was edited stays. */
function rebase(f: Values, from: Profile, to: Profile): Values {
  const edited = changesOf(f, from)
  return Object.fromEntries(Object.entries(valuesOf(to)).map(([k, v]) => [k, k in edited ? f[k as keyof Values] : v])) as Values
}

export function ProfilePage() {
  const { profile } = useAuth()
  if (!profile) return <SkeletonForm />
  return <ProfileForm profile={profile} />
}

/** /me/profile and /admin/profile (book fig 25, layout D-068): header card + side tabs; one form, one save.
 * The picture is saved when it is chosen, and who may see the folder has its own dialog with its own save. */
function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const { hash, key } = useLocation()
  const [f, setF] = useState(() => valuesOf(profile))
  // The profile the form was last matched with; adjusted during render when a refetch brings another one.
  const [base, setBase] = useState(profile)
  if (base !== profile) {
    setBase(profile)
    setF((v) => rebase(v, base, profile))
  }
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0) // D-078: bumps on each successful save to pulse the button
  const staff = isStaff(profile)
  const set = (patch: Partial<Values>) => setF((v) => ({ ...v, ...patch }))
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-bundle'] })
  const changes = changesOf(f, profile)
  const dirty = Object.keys(changes).length > 0
  // The keys of the folder page, so the two lists are read once.
  const certs = useQuery({ queryKey: ['received', profile.id], queryFn: () => listReceived(profile.id) })
  const files = useQuery({ queryKey: ['portfolio', profile.id], queryFn: () => listPortfolio(profile.id) })
  const [tab, setTab] = useState<ProfileTab>('personal')
  const [sharing, setSharing] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)

  // #privacy: the share dialog sends people here, also from this page, where the address may already end with it.
  // Adjusted during render, so the dialog closes in the same pass and the focus below comes after its own.
  const [seen, setSeen] = useState('')
  if (seen !== key) {
    setSeen(key)
    if (hash === '#privacy') { setTab('privacy'); setSharing(false) }
  }
  useEffect(() => {
    const at = hash === '#privacy' ? document.getElementById('privacy') : null
    at?.scrollIntoView?.()
    at?.focus({ preventScroll: true })
  }, [hash, key])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    // Only what this save sends: an old value nobody touched must not block, say, making the folder private.
    const bad: FieldErrors = {
      ...(changes.first_name === '' ? { first_name: 'name_required' } : {}),
      ...(changes.last_name === '' ? { last_name: 'last_name_required' } : {}),
      ...(changes.phone && !/^[0-9+\-\s]{6,20}$/.test(changes.phone) ? { phone: 'invalid_phone' } : {}),
    }
    setErrors(bad)
    setError(null)
    const first = (Object.keys(FIELD_ID) as (keyof FieldErrors)[]).find((k) => bad[k])
    if (first) {
      flushSync(() => setTab('personal')) // all three are in this tab, and a hidden field cannot take the focus
      return document.getElementById(FIELD_ID[first])?.focus()
    }
    if (!dirty) return notifySuccess('ข้อมูลเป็นปัจจุบันแล้ว')
    setBusy(true)
    const r = await updateProfile(profile.id, changes)
    if (r.ok) {
      notifyResult(r, 'บันทึกข้อมูลส่วนตัวแล้ว')
      setSaved((n) => n + 1)
      await refresh()
    } else setError(r.code)
    setBusy(false)
  }

  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  const skills = profile.skills ?? []
  const docs = certs.data && files.data ? docsOf(certs.data, files.data) : null
  const countOf = (kind: 'cert' | 'item') => docs?.filter((d) => d.kind === kind).length ?? '–'
  const work = staff ? 'ข้อมูลการทำงาน' : 'ข้อมูลการศึกษา'
  const tabs: PillTab<ProfileTab>[] = [
    { key: 'personal', label: 'ข้อมูลส่วนตัว' },
    { key: 'work', label: work },
    { key: 'privacy', label: 'ความเป็นส่วนตัว' },
    { key: 'files', label: 'ไฟล์ที่อัปโหลด' },
  ]
  // Hidden, not unmounted, so what was typed stays.
  const panel = (key: ProfileTab) => ({
    role: 'tabpanel', id: `profile-panel-${key}`, 'aria-labelledby': `profile-tab-${key}`, hidden: tab !== key, tabIndex: 0,
    className: 'flex flex-col gap-4',
  }) as const

  return (
    <section className="flex flex-col gap-6">
      {/* D-068: the same header card as the public page, so the owner sees what visitors see. */}
      <ProfileHero name={name} avatarUrl={profile.avatar_url}
        status={<VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} />}
        facts={[profile.position, profile.university].filter((v): v is string => Boolean(v))} skills={skills}
        actions={<Button type="button" variant="secondary" onClick={() => setSharing(true)}>แชร์แฟ้ม</Button>}
        stats={[
          { label: 'เกียรติบัตร', value: countOf('cert'), icon: STAT_ICON.certs },
          { label: 'ผลงาน', value: countOf('item'), icon: STAT_ICON.files },
          { label: 'ทักษะ', value: skills.length, icon: STAT_ICON.skills },
        ]} />

      {/* noValidate: the browser's own messages are not in the words of GLOSSARY.md; save() checks instead. */}
      <form noValidate onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <PillTabs side label="ส่วนของข้อมูลส่วนตัว" idPrefix="profile" tabs={tabs} value={tab} onChange={setTab} />
        <div className="flex flex-col gap-6 rounded-lg bg-paper p-4 shadow-card sm:p-6">
          <div {...panel('personal')}>
            <h2 className="font-display text-xl">ข้อมูลส่วนตัว</h2>
            {/* D-040: photo shown on the home cards and the public portfolio */}
            <ImageUploadField target={{ kind: 'avatar' }} current={profile.avatar_url} name={name} label="รูปโปรไฟล์" onChanged={() => void refresh()} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField id={FIELD_ID.first_name} label="ชื่อ" autoComplete="given-name" value={f.first_name} errorCode={errors.first_name} onChange={(e) => set({ first_name: e.target.value })} required maxLength={100} />
              <TextField id={FIELD_ID.last_name} label="นามสกุล" autoComplete="family-name" value={f.last_name} errorCode={errors.last_name} onChange={(e) => set({ last_name: e.target.value })} required maxLength={100} />
            </div>
            <TextField label="ที่อยู่ (ไม่บังคับ)" autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={500} />
            <TextField id={FIELD_ID.phone} label="เบอร์โทรศัพท์ (ไม่บังคับ)" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} errorCode={errors.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={20} />
            <TextField label="อีเมล" type="email" value={profile.email} readOnly hint="ใช้เข้าสู่ระบบ แก้ไขไม่ได้" />
            <label className="flex flex-col gap-1">
              <span className="font-medium">ข้อมูลส่วนตัวโดยสรุป (ไม่บังคับ)</span>
              <textarea className={`${fieldClass} py-2`} rows={4} maxLength={1000} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />
            </label>
          </div>

          <div {...panel('work')}>
            <h2 className="font-display text-xl">{work}</h2>
            <TextField label={staff ? 'หน่วยงาน' : 'สถานศึกษา'} autoComplete="organization" value={f.university} onChange={(e) => set({ university: e.target.value })} maxLength={200} />
            {profile.role === 'learner' && (
              <label className="flex flex-col gap-1">
                <span className="font-medium">กำลังศึกษา</span>
                <select className={fieldClass} value={f.education_level} onChange={(e) => set({ education_level: e.target.value as Values['education_level'] })}>
                  {!profile.education_level && <option value="">ไม่ระบุ</option>}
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
            <h2 id="privacy" tabIndex={-1} className="font-display text-xl">ความเป็นส่วนตัว</h2>
            <button type="button" onClick={() => setPrivacyOpen(true)}
              className="group flex min-h-12 items-center justify-between gap-3 rounded-full border border-field bg-paper px-5 py-2 text-left font-medium transition-colors duration-150 hover:bg-surface">
              <span>ใครเห็นแฟ้มได้: {VISIBILITY_LABEL[profile.visibility]}</span>
              <span aria-hidden="true" className="transition-transform duration-200 ease-out group-hover:translate-x-1">→</span>
            </button>
          </div>

          <div {...panel('files')}>
            <h2 className="font-display text-xl">ไฟล์ที่อัปโหลด</h2>
            {files.isPending ? <SkeletonRows rows={3} /> : files.isLoadingError ? (
              // The button goes away while the list is read again: the panel keeps the focus.
              <LoadError onRetry={() => { document.getElementById('profile-panel-files')?.focus(); return files.refetch() }} />
            ) : files.data.length === 0 ? <p className="text-ink-soft">ยังไม่มีไฟล์ที่อัปโหลด</p> : (
              <ul className="flex flex-col gap-1">
                {files.data.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 rounded-md bg-surface px-3 py-2">
                    <span className="min-w-0 truncate">{i.title}</span>
                    <span className="shrink-0 text-ink-soft">{i.mime_type === 'application/pdf' ? 'PDF' : 'รูปภาพ'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <FormError code={error} />
          <StickyActions className="justify-end">
            <p role="status" className="mr-auto">{dirty && !busy ? 'มีการแก้ไขที่ยังไม่ได้บันทึก' : ''}</p>
            <Button type="submit" loading={busy} pulse={saved}>บันทึก</Button>
          </StickyActions>
        </div>
      </form>

      <FolderShareDialog open={sharing} profile={profile} onClose={() => setSharing(false)}>
        <PublicPreview profile={profile} privacy={privacyOf(profile.privacy)} />
      </FolderShareDialog>
      <PrivacyDialog open={privacyOpen} profile={profile} onClose={() => setPrivacyOpen(false)} onSaved={refresh} />
    </section>
  )
}

/** What others see, given the privacy choices (book figs 26–27). */
function PublicPreview({ profile, privacy }: { profile: Profile; privacy: Privacy }) {
  const name = (privacy.name && `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim()) || 'ไม่เปิดเผยชื่อ'
  const lines = [
    privacy.education && profile.university,
    privacy.education && profile.education_level && EDUCATION_LEVEL_LABEL[profile.education_level],
    privacy.address && profile.address,
    privacy.phone && profile.phone,
    privacy.email && profile.email,
  ].filter((v): v is string => typeof v === 'string' && v !== '')
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-deep p-5 text-on-dark">
      <p className="font-medium">แบบที่ผู้อื่นเห็น</p>
      <span className="block size-24 overflow-hidden rounded-full border-2 border-paper"><ProfileCover small name={name} image={profile.avatar_url} /></span>
      <p className="font-display text-xl wrap-anywhere">{name}</p>
      {lines.map((l, i) => <p key={i} className="wrap-anywhere">{l}</p>)}
      <VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} tone="dark" />
    </div>
  )
}

type DialogProps = { profile: Profile; onClose: () => void; onSaved: () => Promise<unknown> }

function PrivacyDialog({ open, ...props }: DialogProps & { open: boolean }) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} locked={busy} title="ใครเห็นแฟ้มได้" onClose={props.onClose}>
      <PrivacyForm {...props} busy={busy} setBusy={setBusy} />
    </Dialog>
  )
}

/** Mounted each time the dialog opens, so it starts from the saved profile. Only what was chosen here is held:
 * everything else follows the profile, so a change made elsewhere is shown and not sent back. */
function PrivacyForm({ profile, onClose, onSaved, busy, setBusy }: DialogProps & { busy: boolean; setBusy: (busy: boolean) => void }) {
  const [visibility, setVisibility] = useState<Profile['visibility'] | null>(null)
  const [ticks, setTicks] = useState<Partial<Privacy>>({})
  const [error, setError] = useState<string | null>(null)
  const saved = privacyOf(profile.privacy)
  const choice = visibility ?? profile.visibility
  const privacy = { ...saved, ...ticks }
  // Put back to the saved value is not a choice, as in the page's rebase().
  const tick = (key: keyof Privacy, on: boolean) => setTicks((t) => {
    const next: Partial<Privacy> = { ...t, [key]: on }
    if (on === saved[key]) delete next[key]
    return next
  })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const changes: ProfilePatch = {
      ...(choice !== profile.visibility ? { visibility: choice } : {}),
      ...(JSON.stringify(privacy) !== JSON.stringify(saved) ? { privacy } : {}),
    }
    if (Object.keys(changes).length === 0) return onClose()
    setError(null)
    setBusy(true)
    // A folder that others may open needs a link; one that exists is kept, so links already sent keep working.
    const needsLink = changes.visibility && changes.visibility !== 'private' && !profile.share_slug
    const r = needsLink ? await saveWithNewLink(profile.id, changes) : await updateProfile(profile.id, changes)
    if (r.ok) {
      await onSaved()
      onClose()
      notifyResult(r, 'บันทึกข้อมูลส่วนตัวแล้ว')
    } else setError(r.code)
    setBusy(false)
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
      <PublicPreview profile={profile} privacy={privacy} />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">ข้อมูลที่ผู้อื่นเห็น</legend>
        {PRIVACY_FIELDS.map(({ key, label }) => (
          <label key={key} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-primary" checked={privacy[key]} onChange={(e) => tick(key, e.target.checked)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">ใครเห็นแฟ้มได้</legend>
        {(['public', 'link_only', 'private'] as const).map((v) => (
          <label key={v} className="flex min-h-11 items-start gap-3">
            <input type="radio" name="visibility" className="mt-1 size-5 shrink-0 accent-primary" checked={choice === v} onChange={() => setVisibility(v === profile.visibility ? null : v)}
              aria-label={VISIBILITY_LABEL[v]} aria-describedby={`vis-hint-${v}`} />
            <span><strong>{VISIBILITY_LABEL[v]}</strong><br /><span id={`vis-hint-${v}`} className="text-ink-soft">{VISIBILITY_HINT[v]}</span></span>
          </label>
        ))}
      </fieldset>
      <FormError code={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>บันทึก</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>ยกเลิก</Button>
      </div>
    </form>
  )
}
