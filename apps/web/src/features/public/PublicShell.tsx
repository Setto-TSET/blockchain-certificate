import type { ReactNode } from 'react'
import { PublicFooter, PublicHeader } from './directory'

/** Header, width and footer for public pages (/verify, /p/:slug). Same header and footer as the home page. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-[1920px] flex-col px-4 md:px-10 xl:px-16">
      <PublicHeader />
      <main id="main" className="animate-enter flex flex-1 flex-col gap-10 pt-8 pb-24 md:pt-12">{children}</main>
      <PublicFooter />
    </div>
  )
}
