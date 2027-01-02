import { usePageTitle } from '../lib/usePageTitle'
import { Link } from 'react-router-dom'
import { BackButton } from './BackButton'
import { BrokenChain } from './ui/Chain'

const TEXT = {
  '403': { title: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้', detail: 'บัญชีของคุณไม่มีสิทธิ์ใช้งานส่วนนี้ หากคิดว่าเป็นข้อผิดพลาด ให้ติดต่อผู้ดูแลสถาบันหรือผู้ดูแลระบบ' },
  '404': { title: 'ไม่พบหน้าที่ต้องการ', detail: 'ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว' },
} as const

export function StatusPage({ code }: { code: keyof typeof TEXT }) {
  const t = TEXT[code]
  usePageTitle(t.title)
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <BackButton />
      <BrokenChain className="text-ink-soft" />
      <h1 className="font-display text-3xl">{t.title}</h1>
      <p>{t.detail}</p>
      <Link to="/" className="underline">กลับไปหน้าแรก</Link>
    </main>
  )
}
