import { Link } from 'react-router-dom'
import { Wizard } from '../../../components/wizard/Wizard'
import { AuthCard } from '../AuthCard'
import { registerSteps } from './registerSteps'
import { EMPTY_REGISTER } from './validation'

/** Sign-up as the same popup as sign-in. The draft is kept in storage, so closing the popup loses nothing. */
export function RegisterPage() {
  return (
    <AuthCard title="สมัครใช้งาน" lead="เก็บใบรับรองและผลงานของคุณไว้ในที่เดียว พร้อมแชร์ให้ผู้อื่นตรวจสอบ">
      <Wizard steps={registerSteps} initial={EMPTY_REGISTER} storageKey="register-draft" draftOmit={['password']} bare />
      <p className="text-center">มีบัญชีอยู่แล้ว <Link to="/login" className="font-medium underline">เข้าสู่ระบบ</Link></p>
    </AuthCard>
  )
}
