import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { IDLE_SIGN_OUT } from '../../components/LeaveGuard'
import { signOut } from './authService'
import { useAuth } from './useAuth'

/**
 * Idle sign-out (user request 2026-11-27, PROJECT_PLAN §10): 15 minutes without mouse, keyboard, scroll or touch
 * signs the user out, back to the home page with a notice. Any activity — in any tab of the site — restarts the count.
 * The last-activity time is stored per Supabase session (session_id claim), so a fresh sign-in always starts at 15:00.
 */
export const IDLE_MS = 15 * 60_000
const PREFIX = 'certchain-last-activity:'
const FLAG = 'certchain-timed-out'
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'] as const

let key: string | null = null
let last = Date.now()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const store = {
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  get: () => last,
}

function readStored(k: string): number | null {
  try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && v > 0 ? v : null } catch { return null }
}
let lastWrite = 0
/** Record activity now. Writes to storage at most every 5 s (other tabs pick it up through the storage event). */
export function markActive(now = Date.now()) {
  last = now
  emit()
  if (key && now - lastWrite > 5000) {
    lastWrite = now
    try { localStorage.setItem(key, String(now)) } catch { /* private mode: this tab still counts */ }
  }
}

/** session_id from the access token; "demo" when there is no Supabase session. */
export function sessionKey(accessToken: string | undefined): string {
  if (!accessToken) return 'demo'
  try {
    const claims = JSON.parse(atob((accessToken.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/'))) as { session_id?: string; sub?: string }
    return claims.session_id ?? claims.sub ?? 'session'
  } catch { return 'session' }
}

/** Milliseconds left before the idle sign-out, refreshed every second. */
export function useIdleLeft(): number {
  const lastActive = useSyncExternalStore(store.subscribe, store.get)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [])
  return Math.max(0, IDLE_MS - (Math.max(now, lastActive) - lastActive))
}
export const mmss = (ms: number) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }

/** Mounted once in the signed-in layout: listens for activity and signs out when the time runs out. */
export function IdleWatcher() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const k = PREFIX + sessionKey(session?.access_token)

  useEffect(() => {
    key = k
    // Back to a tab after a long time away (or a reopened browser): the stored time decides, not this page load.
    last = readStored(k) ?? Date.now()
    lastWrite = 0
    if (readStored(k) === null) markActive()
    emit()
    const onActivity = () => markActive()
    const onStorage = (e: StorageEvent) => { if (e.key === k && e.newValue) { last = Math.max(last, Number(e.newValue)); emit() } }
    for (const ev of EVENTS) window.addEventListener(ev, onActivity, { passive: true })
    window.addEventListener('storage', onStorage)
    let done = false
    const check = window.setInterval(() => {
      if (done || Date.now() - last < IDLE_MS) return
      done = true
      try { sessionStorage.setItem(FLAG, '1'); localStorage.removeItem(k) } catch { /* ignore */ }
      // Leave the protected page first so the route guard does not bounce to /login, then end the session.
      navigate('/', { replace: true, state: IDLE_SIGN_OUT })
      void signOut()
    }, 1000)
    return () => {
      for (const ev of EVENTS) window.removeEventListener(ev, onActivity)
      window.removeEventListener('storage', onStorage)
      window.clearInterval(check)
    }
  }, [k, navigate])
  return null
}

/** Home page: the "หมดเวลาการเชื่อมต่อ" popup after an idle sign-out. */
export function TimeoutNotice() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(() => { try { return sessionStorage.getItem(FLAG) === '1' } catch { return false } })
  const close = () => { try { sessionStorage.removeItem(FLAG) } catch { /* ignore */ } setOpen(false) }
  return (
    <Dialog open={open} title="หมดเวลาการเชื่อมต่อ" onClose={close}>
      <p>ไม่มีการใช้งานครบ 15 นาที ระบบจึงออกจากระบบให้อัตโนมัติเพื่อความปลอดภัยของบัญชี</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => { close(); navigate('/login') }}>เข้าสู่ระบบอีกครั้ง</Button>
        <Button variant="secondary" onClick={close}>ปิด</Button>
      </div>
    </Dialog>
  )
}

/** Sidebar: the countdown with a short faint note (rail mode shows the time only). */
export function IdleCountdown({ compact = false }: { compact?: boolean }) {
  const left = useIdleLeft()
  const warn = left < 60_000
  return (
    <p className={`flex flex-col gap-0.5 px-2 ${compact ? 'items-center text-center' : ''}`} aria-live="off">
      <span className={`font-display text-lg tabular ${warn ? 'text-mint' : 'text-on-dark/80'}`}>{mmss(left)}</span>
      {!compact && <span className="text-on-dark/60 leading-snug">ออกจากระบบอัตโนมัติเมื่อไม่ใช้งานครบ 15 นาที</span>}
    </p>
  )
}
