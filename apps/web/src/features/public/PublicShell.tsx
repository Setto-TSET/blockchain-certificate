import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Header + width for public pages (/verify, /p/:slug). Matches the home page header. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col px-4 md:px-8">
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-rule">
        <Link to="/" className="font-display text-xl">CertChain</Link>
        <nav aria-label="เมนูสาธารณะ" className="flex gap-1">
          <Link to="/verify" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">ตรวจสอบใบรับรอง</Link>
          <Link to="/login" className="inline-flex min-h-11 items-center px-2 font-medium underline-offset-4 hover:underline">เข้าสู่ระบบ</Link>
        </nav>
      </header>
      <main id="main" className="animate-enter flex flex-col gap-6 py-8">{children}</main>
    </div>
  )
}
