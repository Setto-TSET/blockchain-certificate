import type { ReactNode } from 'react'
import { PublicFooter, PublicHeader } from './directory'

/** Header, width and footer for public pages (/verify, /p/:slug). Same header and footer as the home page. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-[1240px] flex-col px-4 md:px-10">
      <PublicHeader />
      <main id="main" className="animate-enter flex flex-1 flex-col gap-10 py-8 md:py-12">{children}</main>
      <PublicFooter />
    </div>
  )
}
