import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { DEMO, demoAuth, demoRole, subscribeDemo } from '../../lib/demo'
import { fetchAuthBundle, getSession, onSessionChange } from './authService'
import { touchLastSeen } from '../../services/presence'
import { isOtpSession, type Membership, type Profile } from './session'

export type AuthState = {
  session: Session | null
  profile: Profile | null
  memberships: Membership[]
  otpVerified: boolean
  loading: boolean
}

export const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  return DEMO ? <DemoAuthProvider>{children}</DemoAuthProvider> : <SupabaseAuthProvider>{children}</SupabaseAuthProvider>
}

/** D-028: the signed-in user is the sample role picked on the login page; no Supabase session exists. */
function DemoAuthProvider({ children }: { children: ReactNode }) {
  // Re-render on role picks and demo profile edits.
  const [, bump] = useState(0)
  useEffect(() => subscribeDemo(() => bump((n) => n + 1)), [])
  const a = demoAuth(demoRole())
  const value: AuthState = { ...a, otpVerified: a.session !== null, loading: false }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void getSession().then((s) => {
      if (alive) {
        setSession(s)
        setReady(true)
      }
    })
    const stop = onSessionChange(setSession)
    return () => {
      alive = false
      stop()
    }
  }, [])

  const userId = session?.user.id

  // Presence for /admin/dashboard "online" (0010 touch_last_seen): on sign-in, then every 2 minutes while the tab is visible.
  useEffect(() => {
    if (!userId) return
    const beat = () => { if (document.visibilityState === 'visible') void touchLastSeen() }
    beat()
    const t = window.setInterval(beat, 120_000)
    return () => window.clearInterval(t)
  }, [userId])

  const bundle = useQuery({
    queryKey: ['auth-bundle', userId],
    queryFn: () => fetchAuthBundle(userId as string),
    enabled: Boolean(userId),
  })

  const value: AuthState = {
    session,
    profile: bundle.data?.profile ?? null,
    memberships: bundle.data?.memberships ?? [],
    otpVerified: isOtpSession(session),
    loading: !ready || (Boolean(userId) && bundle.isPending),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
