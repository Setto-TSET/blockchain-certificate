import { Link } from 'react-router-dom'

const linkButton = 'inline-flex min-h-11 items-center rounded-md px-4 font-medium'

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 className="font-display text-5xl">CertChain</h1>
      <p className="text-lg">แฟ้มสะสมผลงานและใบรับรองที่ใครก็ตรวจสอบได้ บันทึกไว้บนบล็อกเชน</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/login" className={`${linkButton} bg-ink text-surface`}>เข้าสู่ระบบ</Link>
        <Link to="/register" className={`${linkButton} border border-rule bg-surface`}>สมัครใช้งาน</Link>
      </div>
    </main>
  )
}
