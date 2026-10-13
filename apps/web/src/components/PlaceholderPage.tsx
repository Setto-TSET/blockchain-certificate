import { Link } from 'react-router-dom'

export function PlaceholderPage({ title, backTo = '../dashboard' }: { title: string; backTo?: string }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="text-ink-soft">ส่วนนี้กำลังพัฒนา และจะเปิดใช้งานในระยะถัดไป</p>
      <Link to={backTo} relative="path" className="underline">กลับไปหน้าภาพรวม</Link>
    </section>
  )
}
