import type { ReactNode } from 'react'
import { BackButton } from '../../components/BackButton'
import { PAGE, PublicFooter, PublicHeader, type HeaderKind } from './PublicChrome'

/**
 * Header, main and footer of every page a visitor can open without an account.
 * `bleed`: main has no side padding, so a page can run a colour band edge to edge and pad its own parts with PAGE.
 */
export function PublicShell({ children, bleed = false, header = 'auto' }: { children: ReactNode; bleed?: boolean; header?: HeaderKind }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader kind={header} />
      <div className={`${PAGE} empty:hidden print:hidden`}><BackButton /></div>
      <main id="main" className={`animate-enter flex flex-1 flex-col ${bleed ? '' : `${PAGE} gap-10 pt-6 pb-16 md:pt-8`}`}>{children}</main>
      <PublicFooter />
    </div>
  )
}
