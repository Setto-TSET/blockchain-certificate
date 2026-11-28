import type { ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { FullPageLoading } from '../../components/FullPageLoading'
import { useAuth } from './useAuth'
import { needsOtp, type MemberRole, type UserRole } from './session'

export function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { session, profile, memberships, otpVerified, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoading />
  // Staff-only areas send anonymous visitors to the staff sign-in, which also refuses non-staff accounts.
  const staffOnly = roles.every((r) => r === 'platform_admin' || r === 'super_admin')
  if (!session || !profile || !profile.is_active) return <Navigate to={staffOnly ? '/admin/login' : '/login'} replace state={{ from: location.pathname }} />
  if (needsOtp(profile, memberships) && !otpVerified) return <Navigate to="/login/otp" replace state={{ from: location.pathname }} />
  if (!roles.includes(profile.role)) return <Navigate to="/403" replace />
  return <>{children}</>
}

export function RequireMemberRole({ roles, children }: { roles: MemberRole[]; children: ReactNode }) {
  const { instId } = useParams()
  const { memberships } = useAuth()
  const membership = memberships.find((m) => m.institution_id === instId)
  if (!membership || !roles.includes(membership.member_role)) return <Navigate to="/403" replace />
  return <>{children}</>
}

export function RequireSession({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <FullPageLoading />
  if (!session) return <Navigate to="/login" replace />
  return <>{children}</>
}
