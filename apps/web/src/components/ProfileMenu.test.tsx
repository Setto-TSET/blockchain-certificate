import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../features/auth/useAuth'
import type { Profile } from '../features/auth/session'
import { signOut } from '../features/auth/authService'
import { ProfileMenu } from './ProfileMenu'

vi.mock('../features/auth/authService', () => ({ signOut: vi.fn(async () => undefined) }))

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
const tokenWithOtpAt = (sec: number) => `${b64({ alg: 'none' })}.${b64({ amr: [{ method: 'otp', timestamp: sec }] })}.x`

function renderMenu(otpSecondsAgo: number | null) {
  const nowSec = Math.floor(Date.now() / 1000)
  const session = { user: { id: 'u1' }, access_token: otpSecondsAgo === null ? `${b64({})}.${b64({ amr: [] })}.x` : tokenWithOtpAt(nowSec - otpSecondsAgo) } as Session
  const profile = { id: 'u1', role: 'learner', first_name: 'ธนกร', last_name: 'ใจดี', email: 't@x.th', avatar_url: null, verified_at: '2026-11-01T00:00:00Z', university: 'ม.ตัวอย่าง', visibility: 'public', share_slug: 'abc123xyz0' } as Profile
  const auth: AuthState = { session, profile, memberships: [], otpVerified: true, loading: false }
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/me/dashboard']}>
        <Routes><Route path="*" element={<ProfileMenu />} /><Route path="/login" element={<p>LOGIN</p>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('ProfileMenu', () => {
  it('opens a quick profile with verification, the reauth countdown and links; Esc closes it', async () => {
    const user = userEvent.setup()
    renderMenu(60)
    await user.click(screen.getByRole('button', { name: 'บัญชีของฉัน: ธนกร ใจดี' }))
    expect(screen.getByRole('region', { name: 'โปรไฟล์โดยย่อ' })).toBeInTheDocument()
    expect(screen.getByText('ผ่านการยืนยัน')).toBeInTheDocument()
    expect(screen.getByText('ม.ตัวอย่าง')).toBeInTheDocument()
    expect(screen.getByText(/^0[34]:[0-5]\d$/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ดูหน้าที่ผู้อื่นเห็น' })).toHaveAttribute('href', '/p/abc123xyz0')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'โปรไฟล์โดยย่อ' })).toBeNull()
  })

  it('without a fresh code shows no countdown, and signs out', async () => {
    const user = userEvent.setup()
    renderMenu(null)
    await user.click(screen.getByRole('button', { name: /บัญชีของฉัน/ }))
    expect(screen.getByText('—')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ออกจากระบบ' }))
    expect(signOut).toHaveBeenCalled()
  })
})
