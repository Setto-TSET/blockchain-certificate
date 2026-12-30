import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { DEMO } from '../../lib/demo'
import { AuthCard } from './AuthCard'
import { DemoPicker } from './DemoPicker'
import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut, verifySignupOtp } from './authService'
import { OtpForm } from './OtpForm'
import { isStaff, isTestAccount, needsOtp } from './session'

type Variant = 'user' | 'admin'
type As = 'student' | 'institution'

const TITLE: Record<As | 'admin', string> = {
  student: 'เข้าสู่ระบบ',
  institution: 'เข้าสู่ระบบในฐานะสถาบัน',
  admin: 'เข้าสู่ระบบสำหรับเจ้าหน้าที่',
}

const ROLES: { id: As | 'admin'; label: string; to: string }[] = [
  { id: 'student', label: 'ผู้ใช้ทั่วไป', to: '/login' },
  { id: 'institution', label: 'สถาบัน', to: '/login?as=institution' },
  { id: 'admin', label: 'เจ้าหน้าที่', to: '/admin/login' },
]

/**
 * Who is signing in. Plain links, so each form keeps its own address; `from` travels along.
 * Switching starts a fresh form, so the pressed link is gone: `switched` tells the new form to focus its current link.
 * Never on a first load, a reload or Back (all POP).
 */
function RoleNav({ current }: { current: As | 'admin' }) {
  const state = useLocation().state as { switched?: boolean } | null
  const type = useNavigationType()
  const currentLink = useRef<HTMLAnchorElement>(null)
  const [focusOnMount] = useState(() => type !== 'POP' && Boolean(state?.switched))
  useEffect(() => { if (focusOnMount) currentLink.current?.focus() }, [focusOnMount])
  return (
    <nav aria-label="บทบาท">
      <ul className="flex gap-1 rounded-full bg-surface p-1">
        {ROLES.map((r) => (
          <li key={r.id} className="flex-auto">
            <Link ref={r.id === current ? currentLink : undefined} to={r.to} state={{ ...state, switched: true }} replace aria-current={r.id === current ? 'page' : undefined}
              className="flex min-h-11 items-center justify-center rounded-full px-2 whitespace-nowrap transition-colors duration-150 hover:underline aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-on-primary">{r.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function LoginPage({ variant = 'user' }: { variant?: Variant }) {
  const [params] = useSearchParams()
  const as = params.get('as') === 'institution' ? 'institution' : 'student'
  // key: switching role starts a clean form, so one role's error or password never shows under another.
  return <LoginForm key={`${variant}-${as}`} variant={variant} as={as} />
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
    // D-074: every role lands on the public home page; ภาพรวม in the menu leads to the institution/staff overview.
    const home = '/'
    if (!otpDone && needsOtp(profile, memberships)) {
      const sent = await sendLoginOtp(mail)
      if (!sent.ok) return setError(sent.code)
      // D-032: a test account's session already carries the code proof, so skip the code page.
      if (isTestAccount(mail)) return navigate(from ?? home, { replace: true })
      navigate('/login/otp', { state: { from, sent: true } })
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
      nav={<RoleNav current={variant === 'admin' ? 'admin' : as} />}
      lead={variant === 'admin' ? 'บัญชีเจ้าหน้าที่สร้างโดยผู้พัฒนาระบบ' : institution ? 'สำหรับผู้ดูแลและผู้ออกเกียรติบัตรของสถาบัน' : 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ'}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="รหัสผ่าน" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Link to={`/login/forgot?back=${encodeURIComponent(location.pathname + location.search)}`} className="-mt-2 inline-flex min-h-11 items-center self-end font-medium underline">ลืมรหัสผ่าน</Link>
        <FormError code={error} />
        <Button type="submit" loading={busy} className="mt-2 w-full">เข้าสู่ระบบ</Button>
      </form>
      {variant === 'user' && (
        <p className="text-center">
          ยังไม่มีบัญชี <Link to={institution ? '/register?as=institution' : '/register'} className="font-medium underline">ลงทะเบียน</Link>
        </p>
      )}
    </AuthCard>
  )
}
