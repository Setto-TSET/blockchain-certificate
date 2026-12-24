import { looksLikeEmail } from '../../lib/email'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { notifyResult } from '../../lib/notify'
import { AuthCard } from './AuthCard'
import { sendPasswordResetCode, setNewPassword, verifyRecoveryOtp } from './authService'
import { loginReturnPath } from './loginPath'
import { OtpForm } from './OtpForm'
import { isPasswordAcceptable, normalizeEmail, passwordStrength } from './register/validation'

type Step = 'email' | 'code' | 'password'
const STRENGTH_LABEL = ['ยังไม่ผ่านเกณฑ์', 'พอใช้', 'ดี', 'แข็งแรง'] as const

/** /login/forgot (D-038): email → 6-digit recovery code → new password. Same card as sign-in. */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const loginPath = loginReturnPath(params.get('back'))
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mail = normalizeEmail(email)

  const sendCode = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!looksLikeEmail(mail)) return setError('invalid_email')
    setBusy(true)
    const r = await sendPasswordResetCode(mail)
    setBusy(false)
    if (r.ok) setStep('code')
    else setError(r.code)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!isPasswordAcceptable(pw)) return setError('weak_password')
    if (pw !== pw2) return setError('password_mismatch')
    setBusy(true)
    const r = await setNewPassword(pw)
    setBusy(false)
    if (!r.ok) return setError(r.code)
    notifyResult(r, 'ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย')
    navigate(loginPath, { replace: true })
  }

  const strength = passwordStrength(pw)
  const lead = step === 'email'
    ? 'กรอกอีเมลที่ใช้สมัคร ระบบจะส่งรหัสยืนยัน 6\u00a0หลักไปให้'
    : step === 'code' ? `ถ้ามีบัญชีที่ใช้อีเมล ${mail} ระบบส่งรหัสยืนยัน 6\u00a0หลักไปแล้ว` : 'ตั้งรหัสผ่านใหม่ที่ไม่เคยใช้กับบัญชีนี้'

  return (
    <AuthCard title={step === 'password' ? 'ตั้งรหัสผ่านใหม่' : 'ลืมรหัสผ่าน'} lead={lead}>
      <div key={step} className="animate-step flex flex-col gap-4">
        {step === 'email' && (
          <form onSubmit={(e) => void sendCode(e)} className="flex flex-col gap-4">
            <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <FormError code={error} />
            <Button type="submit" loading={busy} className="w-full">ส่งรหัสยืนยัน</Button>
          </form>
        )}
        {step === 'code' && (
          <>
            <OtpForm
              email={mail}
              submitLabel="ยืนยันรหัส"
              verify={(token) => verifyRecoveryOtp(mail, token)}
              resend={() => sendPasswordResetCode(mail)}
              onVerified={() => { setError(null); setStep('password') }}
            />
            <button type="button" onClick={() => setStep('email')} className="inline-flex min-h-11 items-center self-start font-medium underline">ใช้อีเมลอื่น</button>
          </>
        )}
        {step === 'password' && (
          <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
            <TextField label="รหัสผ่านใหม่" type="password" autoComplete="new-password" hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข" value={pw} onChange={(e) => setPw(e.target.value)} required />
            <p aria-live="polite" className="text-ink-soft">ความปลอดภัยของรหัสผ่าน: {STRENGTH_LABEL[strength]}</p>
            <TextField label="ยืนยันรหัสผ่านใหม่" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
            <FormError code={error} />
            <Button type="submit" loading={busy} className="w-full">ตั้งรหัสผ่านใหม่</Button>
          </form>
        )}
      </div>
      <p className="text-center">นึกออกแล้ว <Link to={loginPath} className="font-medium underline">เข้าสู่ระบบ</Link></p>
    </AuthCard>
  )
}
