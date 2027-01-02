import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { KeepWords } from '../../components/ui/KeepWords'
import { usePageTitle } from '../../lib/usePageTitle'
import type { HeaderKind } from '../public/PublicChrome'
import { PublicShell } from '../public/PublicShell'

/** The one card of every sign-in and sign-up page. `nav` sits above the title (role links), `aside` under it. */
export function AuthCard({ title, lead, nav, aside, header = 'guest', children }: { title: string; lead?: string; nav?: ReactNode; aside?: ReactNode; header?: HeaderKind; children: ReactNode }) {
  usePageTitle(title)
  return (
    <PublicShell bleed header={header}>
      <div className="grid flex-1 place-items-center bg-brand px-4 py-8 md:py-14">
        <div className="flex w-full max-w-md flex-col gap-5 rounded-lg bg-paper p-6 shadow-card sm:p-8">
          {nav}
          <div className="flex flex-col gap-2">
            <h1 className="text-[1.875rem] font-semibold"><KeepWords>{title}</KeepWords></h1>
            {lead && <p className="text-ink-soft"><KeepWords>{lead}</KeepWords></p>}
            {aside}
          </div>
          <div className="flex flex-col gap-4">
            {children}
            <CaptchaWidget />
            <Link to="/" replace className="inline-flex min-h-11 items-center self-center px-4 font-medium underline">ยกเลิก</Link>
          </div>
        </div>
      </div>
    </PublicShell>
  )
}
