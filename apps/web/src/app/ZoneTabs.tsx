import { NavLink, useLocation } from 'react-router-dom'
import { usePopup } from '../lib/usePopup'
import type { NavItem } from './nav'
import { NavIcon } from './navIcons'

type Props = { items: NavItem[]; hrefOf: (item: NavItem) => string; place: 'top' | 'bottom' }
const TOP = 'inline-flex min-h-11 items-center whitespace-nowrap rounded-full font-medium transition-colors duration-150 hover:bg-surface aria-[current=page]:bg-primary aria-[current=page]:text-on-primary'
const CELL = 'flex min-h-16 w-full flex-col items-center justify-center gap-0.5 px-1 text-center font-medium leading-snug aria-[current=page]:bg-primary aria-[current=page]:text-on-primary data-on:bg-primary data-on:text-on-primary'

/** The institution menu (D-085): in the top bar on a computer, at the bottom of the screen on a phone. */
export function ZoneTabs({ items, hrefOf, place }: Props) {
  if (place === 'top') {
    return (
      <nav aria-label="เมนูสถาบัน" className="hidden gap-0.5 md:flex lg:gap-1">
        {items.map((i) => <NavLink key={i.path} to={hrefOf(i)} className={`${TOP} px-2 lg:px-4`}>{i.label}</NavLink>)}
      </nav>
    )
  }
  // More than four do not fit at 16px on a narrow phone: three, and the rest behind เพิ่มเติม.
  const shown = items.length > 4 ? items.slice(0, 3) : items
  const rest = items.slice(shown.length)
  return (
    <nav aria-label="เมนูสถาบันบนมือถือ" data-bottom-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <ul className="flex">
        {shown.map((i) => (
          <li key={i.path} className="min-w-0 flex-1">
            <NavLink to={hrefOf(i)} className={CELL}><NavIcon zone="institution" path={i.path} />{i.label}</NavLink>
          </li>
        ))}
        {rest.length > 0 && <li className="min-w-0 flex-1"><More items={rest} hrefOf={hrefOf} /></li>}
      </ul>
    </nav>
  )
}

function More({ items, hrefOf }: Omit<Props, 'place'>) {
  const { open, setOpen, root, button, panelId } = usePopup()
  const parts = useLocation().pathname.split('/')
  const here = items.some((i) => parts.includes(i.path))
  // The chosen link goes away with the panel: hand its focus to the button. Also closes when the address stays the same.
  const chosen = () => { button.current?.focus(); setOpen(false) }
  return (
    <div ref={root}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} aria-current={here || undefined} data-on={here || undefined} onClick={() => setOpen((v) => !v)} className={CELL}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-6"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        เพิ่มเติม
      </button>
      {open && (
        <ul id={panelId} className="absolute bottom-[calc(100%+0.5rem)] right-2 flex w-56 flex-col rounded-lg bg-paper p-2 shadow-card">
          {items.map((i) => (
            <li key={i.path}><NavLink to={hrefOf(i)} onClick={chosen} className={`${TOP} w-full gap-3 px-4`}><NavIcon zone="institution" path={i.path} />{i.label}</NavLink></li>
          ))}
        </ul>
      )}
    </div>
  )
}
