import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { newShareSlug, updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { PageHeader } from '../../components/ui/PageHeader'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { useAuth } from '../auth/useAuth'
import { parseSkills } from './skills'

const fieldClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'
type Visibility = Profile['visibility']

export function ProfilePage() {
  const { profile } = useAuth()
  if (!profile) return <p>กำลังโหลด…</p>
  return <ProfileForm profile={profile} />
}

function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    first_name: profile.first_name ?? '', last_name: profile.last_name ?? '', address: profile.address ?? '', bio: profile.bio ?? '',
    skills: (profile.skills ?? []).join(', '), university: profile.university ?? '', position: profile.position ?? '',
    education_level: profile.education_level ?? 'higher',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-bundle'] })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.first_name.trim() || !f.last_name.trim()) return setError('name_required')
    setError(null)
    setBusy(true)
    const r = notifyResult(await updateProfile(profile.id, {
      first_name: f.first_name.trim(), last_name: f.last_name.trim(), address: f.address.trim() || null, bio: f.bio.trim() || null,
      skills: parseSkills(f.skills), university: f.university.trim() || null,
      ...(profile.role === 'learner' ? { education_level: f.education_level } : {}),
      ...(profile.role === 'educator' ? { position: f.position.trim() || null } : {}),
    }), 'บันทึกข้อมูลส่วนตัวแล้ว')
    setBusy(false)
    if (r.ok) await refresh()
  }

  const shareLink = profile.share_slug ? `${window.location.origin}/p/${profile.share_slug}` : null

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <PageHeader title="ข้อมูลส่วนตัว" />
      {/* D-037: photo shown on the home cards and the public portfolio when the portfolio is "เปิดให้ทุกคน" */}
      <ImageUploadField
        target={{ kind: 'avatar' }}
        current={profile.avatar_url}
        name={`${profile.first_name ?? ''} ${profile.last_name ?? ''}`}
        label="รูปโปรไฟล์"
        onChanged={() => void refresh()}
      />

      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface p-4 shadow-card">
        <p className="flex-1">ความเป็นส่วนตัวของแฟ้มสะสมผลงาน: <strong>{VISIBILITY_LABEL[profile.visibility]}</strong></p>
        <Button variant="secondary" onClick={() => setPrivacyOpen(true)}>ตั้งค่าความเป็นส่วนตัว</Button>
        {shareLink && profile.visibility !== 'private' && (
          <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(shareLink).then(
            () => notifyResult({ ok: true, data: undefined }, 'คัดลอกลิงก์แล้ว'),
            () => notifyResult({ ok: false, code: 'internal_error' }, ''),
          )}>คัดลอกลิงก์</Button>
        )}
      </div>

      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="ชื่อ" autoComplete="given-name" value={f.first_name} onChange={(e) => set({ first_name: e.target.value })} required maxLength={100} />
          <TextField label="นามสกุล" autoComplete="family-name" value={f.last_name} onChange={(e) => set({ last_name: e.target.value })} required maxLength={100} />
        </div>
        {profile.role === 'learner' && (
          <label className="flex flex-col gap-1">
            <span className="font-medium">ระดับการศึกษา</span>
            <select className={fieldClass} value={f.education_level} onChange={(e) => set({ education_level: e.target.value as typeof f.education_level })}>
              <option value="secondary">มัธยมศึกษา</option>
              <option value="higher">อุดมศึกษา</option>
              <option value="other">อื่น ๆ</option>
            </select>
          </label>
        )}
        {profile.role === 'educator' && (
          <TextField label="ตำแหน่ง" value={f.position} onChange={(e) => set({ position: e.target.value })} maxLength={100} />
        )}
        <TextField label="สถานศึกษา (ไม่บังคับ)" autoComplete="organization" value={f.university} onChange={(e) => set({ university: e.target.value })} maxLength={200} />
        <TextField label="ที่อยู่ (ไม่บังคับ)" autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={500} />
        <TextField label="ทักษะ (ไม่บังคับ)" hint="คั่นแต่ละทักษะด้วยเครื่องหมายจุลภาค เช่น การเขียนโปรแกรม, ภาษาอังกฤษ (สูงสุด 20 ทักษะ)" value={f.skills} onChange={(e) => set({ skills: e.target.value })} />
        <label className="flex flex-col gap-1">
          <span className="font-medium">ประวัติย่อ (ไม่บังคับ)</span>
          <textarea className={`${fieldClass} py-2`} rows={4} maxLength={1000} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />
        </label>
        <FormError code={error} />
        <Button type="submit" loading={busy} className="w-fit">บันทึก</Button>
      </form>

      <PrivacyDialog open={privacyOpen} profile={profile} onClose={() => setPrivacyOpen(false)} onSaved={async () => { setPrivacyOpen(false); await refresh() }} />
    </section>
  )
}

function PrivacyDialog({ open, profile, onClose, onSaved }: { open: boolean; profile: Profile; onClose: () => void; onSaved: () => Promise<void> }) {
  const [choice, setChoice] = useState<Visibility>(profile.visibility)
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    // A shareable choice needs a link; keep an existing slug so links already sent keep working.
    const needsSlug = choice !== 'private' && !profile.share_slug
    let r = await updateProfile(profile.id, { visibility: choice, ...(needsSlug ? { share_slug: newShareSlug() } : {}) })
    if (!r.ok && r.code === 'conflict' && needsSlug) r = await updateProfile(profile.id, { visibility: choice, share_slug: newShareSlug() })
    setBusy(false)
    notifyResult(r, 'บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว')
    if (r.ok) await onSaved()
  }

  return (
    <Dialog open={open} title="ความเป็นส่วนตัวของแฟ้มสะสมผลงาน" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">ใครเห็นแฟ้มสะสมผลงานของคุณได้</legend>
          {(['public', 'link_only', 'private'] as const).map((v) => (
            <label key={v} className="flex min-h-11 items-start gap-3">
              <input type="radio" name="visibility" className="mt-1 h-5 w-5" checked={choice === v} onChange={() => setChoice(v)} />
              <span><strong>{VISIBILITY_LABEL[v]}</strong><br /><span className="text-ink-soft">{VISIBILITY_HINT[v]}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={busy}>บันทึก</Button>
          <Button type="button" variant="secondary" onClick={onClose}>ยกเลิก</Button>
        </div>
      </form>
    </Dialog>
  )
}

const VISIBILITY_HINT: Record<Visibility, string> = {
  public: 'ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้',
  link_only: 'เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้',
  private: 'มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้',
}
