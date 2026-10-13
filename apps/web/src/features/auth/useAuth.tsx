import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { fetchAuthBundle, getSession, onSessionChange } from './authService'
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
