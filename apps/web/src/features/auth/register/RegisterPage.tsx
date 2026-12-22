import { Link, useSearchParams } from 'react-router-dom'
import { Wizard } from '../../../components/wizard/Wizard'
import { AuthCard } from '../AuthCard'
import { registerSteps } from './registerSteps'
import { emptyRegister, type RegisterKind } from './validation'

/** Sign-up popup: /register (student, book fig 7) or /register?as=institution (fig 9). The draft survives closing the popup. */
export function RegisterPage() {
  const [params] = useSearchParams()
  const kind: RegisterKind = params.get('as') === 'institution' ? 'institution' : 'student'
  const institution = kind === 'institution'
  return (
    <AuthCard
      key={kind}
      title={institution ? 'ลงทะเบียนสถาบัน' : 'ลงทะเบียน'}
      lead={institution ? 'เปิดบัญชีให้สถาบันเพื่ออัปโหลดเกียรติบัตร เจ้าหน้าที่ระบบจะยืนยันสถานะก่อนใช้งาน' : 'เก็บเกียรติบัตรและผลงานของคุณไว้ในที่เดียว พร้อมแชร์ให้ผู้อื่นตรวจสอบ'}
      aside={
        <p>
          มีบัญชีอยู่แล้ว <Link to={`/login?as=${kind}`} className="font-medium underline">เข้าสู่ระบบ</Link>
          {' · '}
          <Link to={institution ? '/register' : '/register?as=institution'} className="inline-block font-medium underline">
            {institution ? 'ลงทะเบียนผู้ใช้ทั่วไป/นักเรียน' : 'ลงทะเบียนสถาบัน'}
          </Link>
        </p>
      }
    >
      <Wizard key={kind} steps={registerSteps} initial={emptyRegister(kind)} storageKey={`register-draft-${kind}`} draftOmit={['password', 'confirm']} bare />
    </AuthCard>
  )
}
