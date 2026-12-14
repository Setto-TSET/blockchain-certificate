import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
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
type As = 'student' | 'institution'

/** Book fig 11: pick the role first; staff go to their own page (accounts made by the developers, no sign-up). */
const ROLE_CHOICES = [
  { id: 'student', title: 'ผู้ใช้ทั่วไป/นักเรียน', desc: 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ ครูและอาจารย์ใช้บัญชีนี้แล้วขอเข้าร่วมสถาบัน' },
  { id: 'institution', title: 'สถาบัน', desc: 'อัปโหลด ตรวจสอบ และเพิกถอนเกียรติบัตรของสถาบัน' },
  { id: 'staff', title: 'เจ้าหน้าที่', desc: 'ดูแลระบบ ยืนยันสถานะสถาบันและสมาชิก' },
] as const

const TITLE: Record<As | 'admin', string> = {
  student: 'เข้าสู่ระบบ',
  institution: 'เข้าสู่ระบบในฐานะสถาบัน',
  admin: 'เข้าสู่ระบบสำหรับเจ้าหน้าที่',
}

function RolePicker() {
  const navigate = useNavigate()
  const location = useLocation()
  const go = (id: (typeof ROLE_CHOICES)[number]['id']) =>
    navigate(id === 'staff' ? '/admin/login' : `/login?as=${id}`, { state: location.state })
  return (
    <AuthCard title="เข้าสู่ระบบ" lead="เลือกบทบาทของคุณ">
      <ul className="grid gap-2.5">
        {ROLE_CHOICES.map((c) => (
          <li key={c.id}>
            {/* Explicit name + description: some accessibility tools computed an empty name from the nested spans (review #16). */}
            <button type="button" onClick={() => go(c.id)} aria-label={c.title} aria-describedby={`role-${c.id}`}
              className="group flex w-full items-center gap-3 rounded-[1.75rem] border border-ink bg-paper px-6 py-3 text-left transition-colors duration-150 hover:bg-brand">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{c.title}</span>
                <span id={`role-${c.id}`} className="leading-relaxed text-ink-soft">{c.desc}</span>
              </span>
              <span aria-hidden="true" className="font-display text-xl transition-transform duration-200 ease-out group-hover:translate-x-1">→</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center">ยังไม่มีบัญชี <Link to="/register" className="font-medium underline">ลงทะเบียน</Link></p>
    </AuthCard>
  )
}

export function LoginPage({ variant = 'user' }: { variant?: Variant }) {
  const [params] = useSearchParams()
  const as = params.get('as')
  // Demo mode has its own sample-account picker (every role), so the role step is skipped there.
  if (variant === 'user' && !DEMO && as !== 'student' && as !== 'institution') return <RolePicker />
  return <LoginForm variant={variant} as={as === 'institution' ? 'institution' : 'student'} />
}

function LoginForm({ variant, as }: { variant: Variant; as: As }) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const institution = variant === 'user' && as === 'institution'
  const title = variant === 'admin' ? TITLE.admin : TITLE[as]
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
    // A plain member (a student who joined) is not institution staff; issuers/admins are.
    const staffOf = memberships.filter((m) => m.member_role !== 'member')
    if (institution && staffOf.length === 0) return reject('not_institution_account')
    // Book fig 15: an institution signs in straight to its own home page.
    const home = institution ? `/institution/${staffOf[0]!.institution_id}/dashboard` : homePath(profile)
    if (!otpDone && needsOtp(profile, memberships)) {
      const sent = await sendLoginOtp(mail)
      if (!sent.ok) return setError(sent.code)
      // D-032: a test account's session already carries the code proof, so skip the code page.
      if (isTestAccount(mail)) return navigate(from ?? home, { replace: true })
      navigate('/login/otp', { state: { from: from ?? (institution ? home : undefined), sent: true } })
      return
    }
    navigate(from ?? home, { replace: true })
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
      <AuthCard title={title}>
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
      title={title}
      lead={variant === 'admin' ? 'บัญชีเจ้าหน้าที่สร้างโดยผู้พัฒนาระบบ' : institution ? 'สำหรับผู้ดูแลและผู้ออกเกียรติบัตรของสถาบัน' : 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ'}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="รหัสผ่าน" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Link to={`/login/forgot?back=${encodeURIComponent(location.pathname + location.search)}`} className="-mt-2 self-end font-medium underline">ลืมรหัสผ่าน</Link>
        <FormError code={error} />
        <Button type="submit" loading={busy} className="mt-2 w-full">เข้าสู่ระบบ</Button>
      </form>
      {variant === 'user' && (
        <p className="text-center">
          ยังไม่มีบัญชี <Link to={institution ? '/register?as=institution' : '/register'} className="font-medium underline">ลงทะเบียน</Link>
        </p>
      )}
      <p className="text-center"><Link to="/login" className="font-medium underline">เลือกบทบาทอื่น</Link></p>
    </AuthCard>
  )
}
