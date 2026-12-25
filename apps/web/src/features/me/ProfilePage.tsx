import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonForm } from '../../components/ui/Skeleton'
import { StickyActions } from '../../components/ui/StickyActions'
import { TextField } from '../../components/ui/TextField'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { PRIVACY_FIELDS, privacyOf } from '../../lib/privacy'
import { updateProfile, type ProfilePatch } from '../../services/profile'
import type { Profile } from '../auth/session'
import { useAuth } from '../auth/useAuth'
import { saveWithNewLink } from './shareSlug'
import { parseSkills } from './skills'

const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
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
  education_level: (p.education_level ?? '') as NonNullable<Profile['education_level']> | '', visibility: p.visibility, privacy: privacyOf(p.privacy),
})
type Values = ReturnType<typeof valuesOf>

const patchOf = (f: Values, p: Profile): ProfilePatch => ({
  first_name: f.first_name.trim(), last_name: f.last_name.trim(), address: f.address.trim() || null, phone: f.phone.trim() || null,
  bio: f.bio.trim() || null, skills: parseSkills(f.skills), university: f.university.trim() || null,
  ...(p.role === 'learner' ? { education_level: f.education_level || null } : {}),
  ...(p.role === 'educator' || isStaff(p) ? { position: f.position.trim() || null } : {}),
  visibility: f.visibility, privacy: f.privacy,
})
/** Only what differs from the saved profile: saving a name must not bring back an older privacy choice made in another tab. */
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

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid scroll-mt-24 grid-cols-1 gap-4 border-b border-rule p-5 last:border-0 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8 md:p-8">
      <h2 id={id} tabIndex={-1} className="scroll-mt-24 text-xl">{title}</h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  )
}

/** /me/profile and /admin/profile (book fig 25): one form in four sections, one save. The picture is saved when it is chosen. */
function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const { hash } = useLocation()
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

  // #privacy: the share dialog of the folder sends people here.
  useEffect(() => {
    const at = hash ? document.getElementById(hash.slice(1)) : null
    at?.scrollIntoView?.()
    at?.focus({ preventScroll: true })
  }, [hash])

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
    if (first) return document.getElementById(FIELD_ID[first])?.focus()
    if (!dirty) return notifySuccess('ข้อมูลเป็นปัจจุบันแล้ว')
    setBusy(true)
    // A folder that others may open needs a link; one that exists is kept, so links already sent keep working.
    const needsLink = changes.visibility && changes.visibility !== 'private' && !profile.share_slug
    const r = needsLink ? await saveWithNewLink(profile.id, changes) : await updateProfile(profile.id, changes)
    if (r.ok) {
      notifyResult(r, 'บันทึกข้อมูลส่วนตัวแล้ว')
      setSaved((n) => n + 1)
      await refresh()
    } else setError(r.code)
    setBusy(false)
  }

  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ข้อมูลส่วนตัว" />
      {/* noValidate: the browser's own messages are not in the words of GLOSSARY.md; save() checks instead. */}
      <form noValidate onSubmit={(e) => void save(e)} className="rounded-lg bg-paper shadow-card">
        <Section id="who" title="รูปและชื่อ">
          <VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} />
          {/* D-040: photo shown on the home cards and the public portfolio */}
          <ImageUploadField target={{ kind: 'avatar' }} current={profile.avatar_url} name={name} label="รูปโปรไฟล์" onChanged={() => void refresh()} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField id={FIELD_ID.first_name} label="ชื่อ" autoComplete="given-name" value={f.first_name} errorCode={errors.first_name} onChange={(e) => set({ first_name: e.target.value })} required maxLength={100} />
            <TextField id={FIELD_ID.last_name} label="นามสกุล" autoComplete="family-name" value={f.last_name} errorCode={errors.last_name} onChange={(e) => set({ last_name: e.target.value })} required maxLength={100} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium">ข้อมูลส่วนตัวโดยสรุป (ไม่บังคับ)</span>
            <textarea className={`${fieldClass} py-2`} rows={4} maxLength={1000} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />
          </label>
        </Section>

        <Section id="contact" title="ข้อมูลติดต่อ">
          <TextField label="ที่อยู่ (ไม่บังคับ)" autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={500} />
          <TextField id={FIELD_ID.phone} label="เบอร์โทรศัพท์ (ไม่บังคับ)" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} errorCode={errors.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={20} />
          <TextField label="อีเมล" type="email" value={profile.email} readOnly hint="ใช้เข้าสู่ระบบ แก้ไขไม่ได้" />
        </Section>

        <Section id="work" title={staff ? 'ข้อมูลการทำงาน' : 'การศึกษาและทักษะ'}>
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
        </Section>

        <Section id="privacy" title="ใครเห็นแฟ้มได้">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">ใครเห็นแฟ้มได้</legend>
            {(['public', 'link_only', 'private'] as const).map((v) => (
              <label key={v} className="flex min-h-11 items-start gap-3">
                <input type="radio" name="visibility" className="mt-1 size-5 shrink-0 accent-primary" checked={f.visibility === v} onChange={() => set({ visibility: v })}
                  aria-label={VISIBILITY_LABEL[v]} aria-describedby={`vis-hint-${v}`} />
                <span><strong>{VISIBILITY_LABEL[v]}</strong><br /><span id={`vis-hint-${v}`} className="text-ink-soft">{VISIBILITY_HINT[v]}</span></span>
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">ข้อมูลที่ผู้อื่นเห็น</legend>
            {PRIVACY_FIELDS.map(({ key, label }) => (
              <label key={key} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5 accent-primary" checked={f.privacy[key]} onChange={(e) => set({ privacy: { ...f.privacy, [key]: e.target.checked } })} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
        </Section>

        {error && <div className="px-5 pb-5 md:px-8"><FormError code={error} /></div>}
        <StickyActions always className="justify-end rounded-b-lg px-5 md:px-8">
          <p role="status" className="mr-auto">{dirty && !busy ? 'มีการแก้ไขที่ยังไม่ได้บันทึก' : ''}</p>
          <Button type="submit" loading={busy} pulse={saved}>บันทึก</Button>
        </StickyActions>
      </form>
    </section>
  )
}
