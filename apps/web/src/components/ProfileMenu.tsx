import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signOut } from '../features/auth/authService'
import { IDLE_MS, mmss, useIdleLeft } from '../features/auth/idle'
import { isStaff } from '../features/auth/session'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL, VISIBILITY_LABEL } from '../lib/labels'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { usePopup } from '../lib/usePopup'
import { VerifiedStatus } from './VerifiedStatus'
import { initialOf } from './ProfileCover'

/** Time left before the idle sign-out (features/auth/idle.tsx): any activity restarts it. */
function IdleBar() {
  const left = useIdleLeft()
  return (
    <div className="flex flex-col gap-2 border-t border-rule px-5 py-4">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-ink-soft">ออกจากระบบอัตโนมัติใน</span>
        <span className={`font-display text-2xl tabular ${left < 60_000 ? 'text-void' : ''}`}>{mmss(left)}</span>
      </div>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-surface-sunk">
        <div className={`h-full rounded-full transition-transform duration-1000 ease-linear ${left < 60_000 ? 'bg-void' : 'bg-primary'}`} style={{ transform: `translateX(-${100 - (left / IDLE_MS) * 100}%)` }} />
      </div>
      <p className="text-ink-soft">ถ้าไม่มีการใช้งานครบ 15 นาที ระบบจะออกจากระบบและกลับไปหน้าหลัก ขยับเมาส์ เลื่อนหน้า หรือกดแป้นพิมพ์เพื่อเริ่มนับใหม่</p>
    </div>
  )
}

const THEMES: [Theme, string][] = [['light', 'สว่าง'], ['dark', 'มืด'], ['system', 'ตามเครื่อง']]

function ThemePicker() {
  const [theme, setChoice] = useState(getTheme)
  return (
    <fieldset className="border-t border-rule px-5 py-4">
      <legend className="float-left mb-2 w-full text-ink-soft">ธีม</legend>
      <div className="clear-both grid grid-cols-3 gap-1 rounded-full border border-field p-1">
        {THEMES.map(([value, label]) => (
          <label key={value} className="grid min-h-11 cursor-pointer place-items-center rounded-full font-medium transition-colors duration-150 hover:bg-surface has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
            <input type="radio" name="theme" className="sr-only" checked={theme === value} onChange={() => { setTheme(value); setChoice(value) }} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Avatar({ name, image, size }: { name: string; image: string | null | undefined; size: 'sm' | 'lg' }) {
  const box = size === 'sm' ? 'size-11 text-lg' : 'size-14 text-2xl'
  return image
    ? <img src={image} alt="" className={`${box} shrink-0 rounded-full border border-field object-cover`} />
    : <span aria-hidden="true" className={`${box} grid shrink-0 place-items-center rounded-full border border-field bg-primary font-display text-on-primary`}>{initialOf(name)}</span>
}

/** Top-right account button: a quick profile card with roles, verification, the idle sign-out countdown and sign-out. */
export function ProfileMenu() {
  const { profile, memberships } = useAuth()
  const navigate = useNavigate()
  const { open, setOpen, root, button, panelId } = usePopup()
  const [busy, setBusy] = useState(false)
  if (!profile) return null
  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  const staffOf = memberships.filter((m) => m.member_role !== 'member')
  const shareLink = profile.share_slug && profile.visibility !== 'private' ? `/p/${profile.share_slug}` : null

  const logout = async () => {
    setBusy(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} aria-label={`บัญชีของฉัน: ${name}`}
        onClick={() => setOpen((v) => !v)}
        className="block rounded-full ring-offset-2 transition-shadow duration-150 hover:ring-2 hover:ring-ink/40 aria-expanded:ring-2 aria-expanded:ring-ink aria-expanded:ring-offset-2">
        <Avatar name={name} image={profile.avatar_url} size="sm" />
      </button>

      {open && (
        <div id={panelId} role="region" aria-label="โปรไฟล์โดยย่อ"
          className="animate-popover absolute right-0 top-[calc(100%+0.75rem)] z-40 flex max-h-[calc(100dvh-6rem-var(--demo-h)-var(--bar-h,0px))] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-y-auto overscroll-contain rounded-lg bg-paper text-ink shadow-card">
          <div className="flex items-center gap-3 p-5">
            <Avatar name={name} image={profile.avatar_url} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-display text-xl leading-snug">{name}</p>
              <p className="truncate text-ink-soft">{profile.email}</p>
            </div>
          </div>

          <dl className="flex flex-col gap-2 border-t border-rule px-5 py-4">
            <div className="flex justify-between gap-4"><dt className="text-ink-soft">บทบาท</dt><dd className="text-right font-medium">{USER_ROLE_LABEL[profile.role]}</dd></div>
            {staffOf.length > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">สถาบัน</dt>
                <dd className="text-right font-medium">{staffOf.map((m) => `${m.institution_name} (${MEMBER_ROLE_LABEL[m.member_role]})`).join(' · ')}</dd>
              </div>
            ) : profile.university && (
              <div className="flex justify-between gap-4"><dt className="text-ink-soft">สถานศึกษา</dt><dd className="text-right font-medium">{profile.university}</dd></div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">สถานะการยืนยัน</dt>
              <dd className="text-right"><VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} /></dd>
            </div>
            <div className="flex justify-between gap-4"><dt className="text-ink-soft">ใครเห็นแฟ้มได้</dt><dd className="text-right font-medium">{VISIBILITY_LABEL[profile.visibility]}</dd></div>
          </dl>

          <ThemePicker />

          <IdleBar />

          <div className="flex flex-col gap-2 border-t border-rule p-4">
            {/* D-074: everyone lands on the home page; staff and institution staff open their overview from here. */}
            {isStaff(profile.role) && <Link to="/admin/dashboard" className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ภาพรวม</Link>}
            {staffOf.map((m) => (
              <Link key={m.institution_id} to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ภาพรวม · {m.institution_name}</Link>
            ))}
            <Link to={isStaff(profile.role) ? '/admin/profile' : '/me/profile'} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ดูและแก้ไขโปรไฟล์</Link>
            {shareLink && <Link to={shareLink} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ดูแบบที่ผู้อื่นเห็น</Link>}
            <button type="button" disabled={busy} onClick={() => void logout()}
              className="flex min-h-12 items-center justify-center rounded-full border border-void font-medium text-void transition-colors duration-150 hover:bg-void hover:text-on-void disabled:opacity-60">
              {busy ? 'กำลังออกจากระบบ…' : 'ออกจากระบบ'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
