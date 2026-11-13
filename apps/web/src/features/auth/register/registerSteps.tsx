import { Link } from 'react-router-dom'
import { TextField } from '../../../components/ui/TextField'
import type { WizardStep } from '../../../components/wizard/Wizard'
import { resendSignupOtp, signUp, verifySignupOtp } from '../authService'
import { OtpForm } from '../OtpForm'
import { normalizeEmail, passwordStrength, toSignUpMeta, validateAccount, validatePersonal, validateRole, type RegisterData } from './validation'

const ROLE_CARDS = [
  { value: 'learner', title: 'นักเรียน/นักศึกษา', desc: 'เก็บใบรับรองและผลงานไว้ในแฟ้มสะสมผลงาน แชร์ให้ผู้อื่นตรวจสอบ' },
  { value: 'educator', title: 'ครู/อาจารย์', desc: 'มีแฟ้มสะสมผลงาน และออกใบรับรองเมื่อได้รับสิทธิ์จากสถาบัน' },
  { value: 'institution', title: 'สถาบัน', desc: 'เปิดบัญชีให้สถาบันเพื่อออกใบรับรอง ต้องรอเจ้าหน้าที่ระบบอนุมัติ' },
] as const

const STRENGTH_LABEL = ['ยังไม่ผ่านเกณฑ์', 'พอใช้', 'ดี', 'แข็งแรง'] as const

const selectClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'
const linkButton = 'inline-flex min-h-11 items-center rounded-md px-4 font-medium'

export const registerSteps: WizardStep<RegisterData>[] = [
  {
    id: 'role',
    title: 'เลือกบทบาท',
    description: 'บทบาทกำหนดเมนูและสิ่งที่คุณทำได้ในระบบ',
    validate: validateRole,
    render: ({ data, setData }) => (
      <fieldset className="grid gap-2.5">
        <legend className="sr-only">บทบาท</legend>
        {ROLE_CARDS.map((card) => (
          <label
            key={card.value}
            className="group flex cursor-pointer items-center gap-3 rounded-md border border-ink px-4 py-3 transition-colors duration-150 hover:bg-surface has-[:checked]:bg-brand has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input type="radio" name="role" value={card.value} checked={data.role === card.value} onChange={() => setData({ role: card.value })} className="sr-only" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium leading-snug">{card.title}</span>
              <span className="text-sm leading-relaxed text-ink-soft group-has-[:checked]:text-ink">{card.desc}</span>
            </span>
            <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full border border-ink bg-paper">
              <span className="size-2.5 scale-0 rounded-full bg-ink transition-transform duration-150 group-has-[:checked]:scale-100" />
            </span>
          </label>
        ))}
      </fieldset>
    ),
  },
  {
    id: 'personal',
    title: 'ข้อมูลส่วนตัว',
    description: 'ชื่อนี้จะแสดงบนใบรับรองที่คุณได้รับ',
    validate: validatePersonal,
    render: ({ data, setData }) => (
      <div className="flex flex-col gap-4">
        <TextField label="ชื่อ" autoComplete="given-name" value={data.first_name} onChange={(e) => setData({ first_name: e.target.value })} />
        <TextField label="นามสกุล" autoComplete="family-name" value={data.last_name} onChange={(e) => setData({ last_name: e.target.value })} />
        {data.role === 'learner' ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="education_level" className="font-medium">ระดับการศึกษา</label>
            <select id="education_level" className={selectClass} value={data.education_level} onChange={(e) => setData({ education_level: e.target.value as RegisterData['education_level'] })}>
              <option value="">เลือกระดับการศึกษา</option>
              <option value="secondary">มัธยมศึกษา</option>
              <option value="higher">อุดมศึกษา</option>
              <option value="other">อื่น ๆ</option>
            </select>
          </div>
        ) : (
          <TextField label="ตำแหน่ง" hint="เช่น ครู, อาจารย์, ผู้ช่วยศาสตราจารย์" value={data.position} onChange={(e) => setData({ position: e.target.value })} />
        )}
        <TextField
          label={data.role === 'learner' ? 'สถานศึกษา (ไม่บังคับ)' : 'สถานศึกษาที่สังกัด (ไม่บังคับ)'}
          autoComplete="organization"
          value={data.university}
          onChange={(e) => setData({ university: e.target.value })}
        />
      </div>
    ),
  },
  {
    id: 'account',
    title: 'ตั้งค่าบัญชี',
    description: 'ใช้อีเมลและรหัสผ่านนี้เข้าสู่ระบบ ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลนี้',
    nextLabel: 'สร้างบัญชี',
    validate: async (data) => {
      const check = validateAccount(data)
      if (check !== true) return check
      const result = await signUp({ email: normalizeEmail(data.email), password: data.password, meta: toSignUpMeta(data) })
      return result.ok ? true : result.code
    },
    render: ({ data, setData }) => {
      const strength = passwordStrength(data.password)
      return (
        <div className="flex flex-col gap-4">
          <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={data.email} onChange={(e) => setData({ email: e.target.value })} />
          <TextField
            label="รหัสผ่าน"
            type="password"
            autoComplete="new-password"
            hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข"
            value={data.password}
            onChange={(e) => setData({ password: e.target.value })}
          />
          <div className="flex items-center gap-3" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {[1, 2, 3].map((n) => <span key={n} className={`h-2 flex-1 rounded-sm ${strength >= n ? 'bg-ink' : 'bg-rule'}`} />)}
            </div>
            <span className="text-sm">ความปลอดภัยของรหัสผ่าน: {STRENGTH_LABEL[strength]}</span>
          </div>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={data.consent} onChange={(e) => setData({ consent: e.target.checked })} />
            <span>
              ฉันยอมรับ <Link to="/terms" target="_blank" className="underline">เงื่อนไขการใช้งาน</Link> และ{' '}
              <Link to="/privacy" target="_blank" className="underline">นโยบายความเป็นส่วนตัว</Link>
            </span>
          </label>
        </div>
      )
    },
  },
  {
    id: 'verify',
    title: 'ยืนยันอีเมล',
    description: 'กรอกรหัสยืนยัน 6 หลักจากอีเมล เพื่อยืนยันว่าอีเมลนี้เป็นของคุณ',
    lockBack: true,
    ownControls: true,
    render: ({ data, next }) => {
      const email = normalizeEmail(data.email)
      return (
        <OtpForm
          email={email}
          submitLabel="ยืนยันอีเมล"
          verify={(token) => verifySignupOtp(email, token)}
          resend={() => resendSignupOtp(email)}
          onVerified={() => void next()}
        />
      )
    },
  },
  {
    id: 'done',
    title: 'เสร็จสิ้น',
    description: 'บัญชีของคุณพร้อมใช้งานแล้ว',
    final: true,
    render: ({ data }) => (
      <div className="flex flex-col gap-4">
        <p className="font-display text-3xl">ยินดีต้อนรับสู่ CertChain!</p>
        {data.role === 'institution' ? (
          <p>ขั้นต่อไป ลงทะเบียนสถาบันเพื่อขอสิทธิ์ออกใบรับรอง เจ้าหน้าที่ระบบจะตรวจสอบก่อนอนุมัติ</p>
        ) : (
          <p>เริ่มจากสิ่งที่คุณต้องการได้เลย</p>
        )}
        <div className="flex flex-wrap gap-3">
          {data.role === 'institution' && <Link to="/institution/register" className={`${linkButton} bg-ink text-on-dark`}>ลงทะเบียนสถาบัน</Link>}
          <Link to="/me/profile" className={`${linkButton} ${data.role === 'institution' ? 'border border-ink' : 'bg-ink text-on-dark'}`}>เติมข้อมูลส่วนตัว</Link>
          <Link to="/me/upload" className={`${linkButton} border border-ink`}>อัปโหลดผลงานแรก</Link>
          {data.role !== 'institution' && <Link to="/me/institutions" className={`${linkButton} border border-ink`}>เข้าร่วมสถาบัน</Link>}
        </div>
      </div>
    ),
  },
]
