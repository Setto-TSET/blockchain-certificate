import { BackButton } from '../../../components/BackButton'
import { Link } from 'react-router-dom'
import { CaptchaWidget } from '../../../components/Turnstile'
import { Wizard } from '../../../components/wizard/Wizard'
import { registerSteps } from './registerSteps'
import { EMPTY_REGISTER } from './validation'

export function RegisterPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-8">
      <BackButton className="-mx-2" />
      <h1 className="font-display text-3xl">สมัครใช้งาน</h1>
      <Wizard steps={registerSteps} initial={EMPTY_REGISTER} storageKey="register-draft" draftOmit={['password']} />
      <CaptchaWidget />
      <p>มีบัญชีอยู่แล้ว <Link to="/login" className="underline">เข้าสู่ระบบ</Link></p>
    </main>
  )
}
