import type { ReactNode } from 'react'
import { PublicHeader } from './directory'

/** Header + width for public pages (/verify, /p/:slug). Same header as the home page. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col px-4 md:px-8">
      <PublicHeader />
      <main id="main" className="animate-enter flex flex-col gap-6 py-8">{children}</main>
    </div>
  )
}
