import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { DEMO } from '../../lib/demo'
import { AuthCard } from './AuthCard'
import { DemoPicker } from './DemoPicker'
import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut, verifySignupOtp } from './authService'
import { OtpForm } from './OtpForm'
import { homePath, isStaff, isTestAccount, needsOtp } from './session'

type Variant = 'user' | 'admin'

export function LoginPage({ variant = 'user' }: { variant?: Variant }) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null)

  /** After a valid password (or a fresh signup confirmation): enforce account state and the second step. */
  const proceed = async (userId: string, mail: string, otpDone: boolean) => {
    const { profile, memberships } = await fetchAuthBundle(userId)
    const reject = async (code: string) => {
      await signOut()
      setError(code)
    }
    if (!profile) return reject('profile_missing')
    if (!profile.is_active) return reject('account_suspended')
    if (variant === 'admin' && !isStaff(profile.role)) return reject('not_staff_account')
    if (!otpDone && needsOtp(profile, memberships)) {
      const sent = await sendLoginOtp(mail)
      if (!sent.ok) return setError(sent.code)
      // D-032: a test account's session already carries the code proof, so skip the code page.
      if (isTestAccount(mail)) return navigate(from ?? homePath(profile), { replace: true })
      navigate('/login/otp', { state: { from, sent: true } })
      return
    }
    navigate(from ?? homePath(profile), { replace: true })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const mail = email.trim().toLowerCase()
      const result = await signInWithPassword(mail, password)
      if (result.ok) {
        await proceed(result.data.userId, mail, false)
      } else if (result.code === 'email_not_confirmed') {
        const resent = await resendSignupOtp(mail)
        if (resent.ok) setConfirmEmail(mail)
        else setError(resent.code)
      } else {
        setError(result.code)
      }
    } catch {
      setError('network_error')
    } finally {
      setBusy(false)
    }
  }

  if (DEMO) {
    return (
      <AuthCard title={variant === 'admin' ? 'เข้าสู่ระบบสำหรับเจ้าหน้าที่ระบบ' : 'เข้าสู่ระบบ'}>
        <DemoPicker staffOnly={variant === 'admin'} />
      </AuthCard>
    )
  }

  if (confirmEmail) {
    return (
      <AuthCard title="ยืนยันอีเมลก่อนเข้าสู่ระบบ">
        <OtpForm
          email={confirmEmail}
          submitLabel="ยืนยันอีเมล"
          verify={(token) => verifySignupOtp(confirmEmail, token)}
          resend={() => resendSignupOtp(confirmEmail)}
          onVerified={({ userId }) => void proceed(userId, confirmEmail, true)}
        />
        <FormError code={error} />
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title={variant === 'admin' ? 'เข้าสู่ระบบสำหรับเจ้าหน้าที่ระบบ' : 'เข้าสู่ระบบ'}
      lead={variant === 'admin' ? undefined : 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ'}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="รหัสผ่าน" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {variant === 'user' && <Link to="/login/forgot" className="-mt-2 self-end font-medium underline">ลืมรหัสผ่าน</Link>}
        <FormError code={error} />
        <Button type="submit" loading={busy} className="mt-2 w-full">เข้าสู่ระบบ</Button>
      </form>
      {variant === 'user' && <p className="text-center">ยังไม่มีบัญชี <Link to="/register" className="font-medium underline">สมัครใช้งาน</Link></p>}
    </AuthCard>
  )
}
