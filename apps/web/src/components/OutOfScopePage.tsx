import { Link } from 'react-router-dom'
import { PageHeader } from './ui/PageHeader'

/** Menu items cut from the MVP (D-025): say so plainly instead of a vague "coming soon". */
export function OutOfScopePage({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={title} />
      <div className="flex max-w-2xl flex-col gap-3 rounded-lg bg-surface p-6 shadow-card md:p-8">
        <p className="text-lg font-medium">ยังไม่เปิดให้ใช้งานในเวอร์ชันนี้</p>
        <p>{detail}</p>
        <Link to="../dashboard" relative="path" className="self-start font-medium underline">กลับไปหน้าภาพรวม</Link>
      </div>
    </section>
  )
}
