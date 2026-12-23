import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { LeaveGuard } from '../../components/LeaveGuard'
import { AuthContext, type AuthState } from './useAuth'
import type { Profile } from './session'
import { signOut } from './authService'
import { IDLE_MS, IdleCountdown, IdleWatcher, markActive, mmss, sessionKey, TimeoutNotice } from './idle'

vi.mock('./authService', () => ({ signOut: vi.fn(async () => undefined) }))

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
const token = `${b64({ alg: 'none' })}.${b64({ session_id: 'sess-1', sub: 'u1' })}.x`

function renderZone() {
  const auth: AuthState = { session: { access_token: token, user: { id: 'u1' } } as Session, profile: { id: 'u1' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/me/dashboard']}>
        <Routes>
          <Route path="/me/dashboard" element={<><IdleWatcher /><IdleCountdown /><p>ZONE</p></>} />
          <Route path="/" element={<><p>HOME</p><TimeoutNotice /></>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: false }); localStorage.clear(); sessionStorage.clear() })
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

describe('idle sign-out', () => {
  it('reads the session id so every sign-in starts a fresh count', () => {
    expect(sessionKey(token)).toBe('sess-1')
    expect(sessionKey(undefined)).toBe('demo')
    expect(mmss(IDLE_MS)).toBe('15:00')
    expect(mmss(61_000)).toBe('01:01')
  })

  it('counts down, restarts on activity, then signs out to home with the notice after 15 idle minutes', async () => {
    renderZone()
    expect(screen.getByText('15:00')).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(10 * 60_000) })
    expect(screen.getByText('05:00')).toBeInTheDocument()
    act(() => markActive())
    await act(async () => { vi.advanceTimersByTime(1000) })
    expect(screen.getByText(/^14:5\d$/)).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(IDLE_MS + 1000) })
    expect(signOut).toHaveBeenCalled()
    expect(screen.getByText('HOME')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'หมดเวลาการเชื่อมต่อ' })).toBeInTheDocument()
  })

  it.each([true, false])('is never held by the leave guard of a run (canLeave=%s)', async (canLeave) => {
    const auth = { session: { access_token: token, user: { id: 'u1' } } as Session } as AuthState
    const router = createMemoryRouter([
      { path: '/run', element: <><IdleWatcher /><LeaveGuard canLeave={canLeave} /></> },
      { path: '/', element: <><p>HOME</p><TimeoutNotice /></> },
    ], { initialEntries: ['/run'] })
    render(<AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>)
    await act(async () => {}) // useBlocker registers in a second effect pass
    await act(async () => { vi.advanceTimersByTime(IDLE_MS + 1000) })
    expect(signOut).toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByRole('dialog', { name: 'หมดเวลาการเชื่อมต่อ' })).toBeInTheDocument()
  })

  it('signs out at once when the tab comes back after the stored activity is older than 15 minutes', async () => {
    localStorage.setItem('certchain-last-activity:sess-1', String(Date.now() - IDLE_MS - 5000))
    renderZone()
    await act(async () => { vi.advanceTimersByTime(1100) })
    expect(signOut).toHaveBeenCalled()
  })
})
