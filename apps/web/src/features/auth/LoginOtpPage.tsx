import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { AuthCard } from './AuthCard'
import { sendLoginOtp, signOut, verifyLoginOtp } from './authService'
import { OtpForm } from './OtpForm'
import { homePath } from './session'
import { useAuth } from './useAuth'

export function LoginOtpPage() {
  const { session, profile, otpVerified } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { from?: string; sent?: boolean } | null
  const [sent, setSent] = useState(Boolean(state?.sent))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const email = session?.user.email ?? ''
  const destination = state?.from ?? (profile ? homePath(profile) : '/')

  if (otpVerified && profile) return <Navigate to={destination} replace />

  const switchAccount = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const send = async () => {
    setBusy(true)
    setError(null)
    const result = await sendLoginOtp(email)
    setBusy(false)
    if (result.ok) setSent(true)
    else setError(result.code)
  }

  return (
    <AuthCard title="การยืนยัน 2 ขั้นตอน">
      {sent ? (
        <OtpForm
          email={email}
          submitLabel="เข้าสู่ระบบ"
          verify={(token) => verifyLoginOtp(email, token)}
          resend={() => sendLoginOtp(email)}
          onVerified={() => navigate(destination, { replace: true })}
        />
      ) : (
        <>
          <p>บัญชีนี้ต้องยืนยันด้วยรหัสยืนยัน 6 หลักทางอีเมลทุกครั้งที่เข้าสู่ระบบ</p>
          <FormError code={error} />
          <Button loading={busy} onClick={() => void send()}>ส่งรหัสยืนยันไปที่อีเมล</Button>
        </>
      )}
      <Button variant="secondary" onClick={() => void switchAccount()}>ใช้บัญชีอื่น</Button>
    </AuthCard>
  )
}
