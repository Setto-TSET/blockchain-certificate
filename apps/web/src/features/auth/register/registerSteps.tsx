import { Link } from 'react-router-dom'
import { TextField } from '../../../components/ui/TextField'
import type { WizardStep } from '../../../components/wizard/Wizard'
import { notifyResult } from '../../../lib/notify'
import { registerInstitution } from '../../../services/institutions'
import { resendSignupOtp, signUp, verifySignupOtp } from '../authService'
import { OtpForm } from '../OtpForm'
import { normalizeEmail, passwordStrength, toSignUpMeta, validateRegister, type RegisterData } from './validation'

const STRENGTH_LABEL = ['ยังไม่ผ่านเกณฑ์', 'พอใช้', 'ดี', 'แข็งแรง'] as const
const linkButton = 'inline-flex min-h-11 items-center rounded-full px-4 font-medium'

/** One form, two field sets — book figs 7 (student) and 9 (institution). */
function RegisterFields({ data, setData }: { data: RegisterData; setData: (p: Partial<RegisterData>) => void }) {
  const strength = passwordStrength(data.password)
  const institution = data.kind === 'institution'
  return (
    <div className="flex flex-col gap-4">
      {institution ? (
        <TextField label="ชื่อสถาบัน" hint="เช่น มหาวิทยาลัย โรงเรียน หรือหน่วยงานที่ออกเกียรติบัตร" autoComplete="organization" maxLength={200}
          value={data.institution_name} onChange={(e) => setData({ institution_name: e.target.value })} />
      ) : (
        <>
          <TextField label="ชื่อ-นามสกุล" hint="ชื่อนี้จะแสดงบนเกียรติบัตรที่คุณได้รับ" autoComplete="name"
            value={data.full_name} onChange={(e) => setData({ full_name: e.target.value })} />
          <TextField label="มหาวิทยาลัย (ไม่บังคับ)" autoComplete="organization" value={data.university} onChange={(e) => setData({ university: e.target.value })} />
        </>
      )}
      <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={data.email} onChange={(e) => setData({ email: e.target.value })} />
      {institution && (
        <TextField label="ที่อยู่" autoComplete="street-address" maxLength={500} value={data.address} onChange={(e) => setData({ address: e.target.value })} />
      )}
      <TextField label="รหัสผ่าน" type="password" autoComplete="new-password" hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข"
        value={data.password} onChange={(e) => setData({ password: e.target.value })} />
      <div className="flex items-center gap-3" aria-live="polite">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[1, 2, 3].map((n) => <span key={n} className={`h-2 flex-1 rounded-sm ${strength >= n ? 'bg-ink' : 'bg-rule'}`} />)}
        </div>
        <span>ความปลอดภัยของรหัสผ่าน: {STRENGTH_LABEL[strength]}</span>
      </div>
      <TextField label="ยืนยันรหัสผ่าน" type="password" autoComplete="new-password" value={data.confirm} onChange={(e) => setData({ confirm: e.target.value })} />
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={data.consent} onChange={(e) => setData({ consent: e.target.checked })} />
        <span>
          ฉันยอมรับ <Link to="/terms" target="_blank" className="underline">เงื่อนไขการใช้งาน</Link> และ{' '}
          <Link to="/privacy" target="_blank" className="underline">นโยบายความเป็นส่วนตัว</Link>
        </span>
      </label>
    </div>
  )
}

export const registerSteps: WizardStep<RegisterData>[] = [
  {
    id: 'form',
    title: 'กรอกข้อมูล',
    description: 'ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลนี้',
    nextLabel: 'ลงทะเบียน',
    validate: async (data) => {
      const check = validateRegister(data)
      if (check !== true) return check
      const result = await signUp({ email: normalizeEmail(data.email), password: data.password, meta: toSignUpMeta(data) })
      return result.ok ? true : result.code
    },
    render: ({ data, setData }) => <RegisterFields data={data} setData={setData} />,
  },
  {
    id: 'verify',
    title: 'ยืนยันอีเมล',
    description: 'กรอกรหัสยืนยัน 6 หลักจากอีเมล เพื่อยืนยันว่าอีเมลนี้เป็นของคุณ',
    lockBack: true,
    ownControls: true,
    render: ({ data, next }) => {
      const email = normalizeEmail(data.email)
      const onVerified = async () => {
        if (data.kind === 'institution') {
          // The session exists now: send the institution for staff verification (book fig 10 → คำขอยืนยันสถานะ).
          const r = await registerInstitution({ name: data.institution_name.trim(), address: data.address.trim(), contact_email: email, website: '' })
          notifyResult(r, 'ส่งคำขอยืนยันสถานะสถาบันแล้ว')
        }
        await next()
      }
      return (
        <OtpForm email={email} submitLabel="ยืนยันอีเมล" verify={(token) => verifySignupOtp(email, token)}
          resend={() => resendSignupOtp(email)} onVerified={() => void onVerified()} />
      )
    },
  },
  {
    id: 'done',
    title: 'ลงทะเบียนสำเร็จ',
    description: 'บัญชีของคุณพร้อมใช้งานแล้ว',
    final: true,
    render: ({ data }) => (
      <div className="flex flex-col gap-4">
        <p className="font-display text-3xl">ลงทะเบียนสำเร็จ</p>
        {data.kind === 'institution'
          ? <p>เจ้าหน้าที่ระบบจะตรวจสอบสถาบันของคุณ เมื่อผ่านการยืนยันแล้วจึงอัปโหลดเกียรติบัตรได้ ระหว่างนี้แก้ไขข้อมูลสถาบันได้ที่เมนูสถาบันของฉัน</p>
          : <p>เริ่มเก็บเกียรติบัตรและผลงานในแฟ้มสะสมผลงานของคุณได้เลย</p>}
        <div className="flex flex-wrap gap-3">
          <Link to={data.kind === 'institution' ? '/me/institutions' : '/me/dashboard'} className={`${linkButton} bg-primary text-on-primary`}>เรียบร้อย</Link>
        </div>
      </div>
    ),
  },
]
