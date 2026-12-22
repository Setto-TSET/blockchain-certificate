import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { signOut } from '../features/auth/authService'
import { IDLE_MS, mmss, useIdleLeft } from '../features/auth/idle'
import { isStaff } from '../features/auth/session'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL, VISIBILITY_LABEL } from '../lib/labels'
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
        <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${left < 60_000 ? 'bg-void' : 'bg-seal'}`} style={{ width: `${(left / IDLE_MS) * 100}%` }} />
      </div>
      <p className="text-ink-soft">ถ้าไม่มีการใช้งานครบ 15 นาที ระบบจะออกจากระบบและกลับไปหน้าหลัก ขยับเมาส์ เลื่อนหน้า หรือกดแป้นพิมพ์เพื่อเริ่มนับใหม่</p>
    </div>
  )
}

function Avatar({ name, image, size }: { name: string; image: string | null | undefined; size: 'sm' | 'lg' }) {
  const box = size === 'sm' ? 'size-11 text-lg' : 'size-14 text-2xl'
  return image
    ? <img src={image} alt="" className={`${box} shrink-0 rounded-full border border-ink object-cover`} />
    : <span aria-hidden="true" className={`${box} grid shrink-0 place-items-center rounded-full border border-ink bg-ink font-display text-on-dark`}>{initialOf(name)}</span>
}

/** Top-right account button: a quick profile card with roles, verification, the idle sign-out countdown and sign-out. */
export function ProfileMenu() {
  const { profile, memberships } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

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
          className="animate-popover absolute right-0 top-[calc(100%+0.75rem)] z-40 flex w-[min(22rem,calc(100vw-2rem))] flex-col rounded-lg bg-paper text-ink shadow-card">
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
            <div className="flex justify-between gap-4"><dt className="text-ink-soft">การเปิดเผยโปรไฟล์</dt><dd className="text-right font-medium">{VISIBILITY_LABEL[profile.visibility]}</dd></div>
          </dl>

          <IdleBar />

          <div className="flex flex-col gap-2 border-t border-rule p-4">
            {/* D-074: everyone lands on the home page; staff and institution staff open their overview from here. */}
            {isStaff(profile.role) && <Link to="/admin/dashboard" className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ภาพรวม</Link>}
            {staffOf.map((m) => (
              <Link key={m.institution_id} to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ภาพรวม · {m.institution_name}</Link>
            ))}
            <Link to={isStaff(profile.role) ? '/admin/profile' : '/me/profile'} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ดูและแก้ไขโปรไฟล์</Link>
            {shareLink && <Link to={shareLink} className="flex min-h-11 items-center rounded-md px-3 font-medium transition-colors duration-150 hover:bg-surface">ดูหน้าที่ผู้อื่นเห็น</Link>}
            <button type="button" disabled={busy} onClick={() => void logout()}
              className="flex min-h-12 items-center justify-center rounded-md border border-void font-medium text-void transition-colors duration-150 hover:bg-void hover:text-on-dark disabled:opacity-60">
              {busy ? 'กำลังออกจากระบบ…' : 'ออกจากระบบ'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
