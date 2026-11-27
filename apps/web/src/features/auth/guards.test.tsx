import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from './useAuth'
import { RequireMemberRole, RequireRole, RequireSession } from './guards'
import type { Profile } from './session'

vi.mock('./authService', () => ({}))

const otpSession = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'otp' }] }))}.y`, user: { id: 'u1' } } as Session
const pwSession = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'password' }] }))}.y`, user: { id: 'u1' } } as Session
const profile = (over: Partial<Profile> = {}) => ({ id: 'u1', role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile

function state(over: Partial<AuthState> = {}): AuthState {
  return { session: otpSession, profile: profile(), memberships: [], otpVerified: true, loading: false, ...over }
}

function renderAt(path: string, auth: AuthState, element: ReactNode, routePath = path) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={element} />
          <Route path="/login" element={<p>LOGIN</p>} />
          <Route path="/admin/login" element={<p>STAFF LOGIN</p>} />
          <Route path="/login/otp" element={<p>OTP</p>} />
          <Route path="/403" element={<p>FORBIDDEN</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const page = <p>SECRET</p>

describe('RequireRole on staff pages', () => {
  const staffPage = <RequireRole roles={['platform_admin', 'super_admin']}>{page}</RequireRole>
  it('sends an anonymous visitor to the staff sign-in, never the page', () => {
    renderAt('/admin/dashboard', state({ session: null, profile: null }), staffPage)
    expect(screen.getByText('STAFF LOGIN')).toBeInTheDocument()
    expect(screen.queryByText('SECRET')).toBeNull()
  })
  it('refuses a signed-in learner', () => {
    renderAt('/admin/dashboard', state(), staffPage)
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
  it('refuses a suspended staff account', () => {
    renderAt('/admin/dashboard', state({ profile: profile({ role: 'platform_admin', is_active: false }) }), staffPage)
    expect(screen.getByText('STAFF LOGIN')).toBeInTheDocument()
  })
  it('asks staff for the emailed code before the page', () => {
    renderAt('/admin/dashboard', state({ session: pwSession, otpVerified: false, profile: profile({ role: 'platform_admin' }) }), staffPage)
    expect(screen.getByText('OTP')).toBeInTheDocument()
  })
  it('shows the page to signed-in staff with the code', () => {
    renderAt('/admin/dashboard', state({ profile: profile({ role: 'super_admin' }) }), staffPage)
    expect(screen.getByText('SECRET')).toBeInTheDocument()
  })
})

describe('RequireRole', () => {
  it('shows loading while auth resolves', () => {
    renderAt('/x', state({ loading: true }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
  it('sends anonymous users to /login', () => {
    renderAt('/x', state({ session: null, profile: null }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
  it('sends suspended users to /login', () => {
    renderAt('/x', state({ profile: profile({ is_active: false }) }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
  it('asks for the code when the role requires it and the session is password-only', () => {
    renderAt('/x', state({ session: pwSession, otpVerified: false, profile: profile({ role: 'super_admin' }) }), <RequireRole roles={['super_admin']}>{page}</RequireRole>)
    expect(screen.getByText('OTP')).toBeInTheDocument()
  })
  it('lets a learner without the second step in', () => {
    renderAt('/x', state({ session: pwSession, otpVerified: false }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('SECRET')).toBeInTheDocument()
  })
  it('forbids the wrong role', () => {
    renderAt('/x', state(), <RequireRole roles={['platform_admin']}>{page}</RequireRole>)
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
})

describe('RequireMemberRole', () => {
  const memberships = [{ institution_id: 'i1', member_role: 'issuer' as const, institution_name: 'สถาบัน' }]
  it('allows a matching membership', () => {
    renderAt('/institution/i1', state({ memberships }), <RequireMemberRole roles={['issuer']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('SECRET')).toBeInTheDocument()
  })
  it('forbids another institution', () => {
    renderAt('/institution/i2', state({ memberships }), <RequireMemberRole roles={['issuer']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
  it('forbids a lower member role', () => {
    renderAt('/institution/i1', state({ memberships }), <RequireMemberRole roles={['owner', 'admin']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
})

describe('RequireSession', () => {
  it('needs a session', () => {
    renderAt('/x', state({ session: null }), <RequireSession>{page}</RequireSession>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
})
