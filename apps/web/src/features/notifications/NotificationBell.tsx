import { Link } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { usePopup } from '../../lib/usePopup'
import { NotificationList } from './NotificationList'
import { useNotifications } from './useNotifications'

/** Bell beside the account button (PROJECT_PLAN §11.1): unread count, the newest five, and a link to all of them. */
export function NotificationBell() {
  const { open, setOpen, root, button, panelId } = usePopup()
  const { list, unread, read } = useNotifications()
  // What was pressed goes away with the panel, so the bell takes the focus.
  const close = () => { button.current?.focus(); setOpen(false) }
  return (
    // Positioned on its own only from sm up: on a phone the panel lines up with the header group instead, so it stays on screen.
    <div ref={root} className="sm:relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `การแจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : 'การแจ้งเตือน'}
        className="relative grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-surface-sunk aria-expanded:bg-surface-sunk">
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20h4" /></svg>
        {unread > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-6 min-w-6 place-items-center rounded-full border border-field bg-brand px-1 text-sm font-semibold leading-none tabular">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div id={panelId} role="region" aria-label="การแจ้งเตือน"
          className="animate-popover absolute right-0 top-[calc(100%+0.75rem)] z-40 flex max-h-[min(36rem,calc(100dvh-7rem-var(--demo-h,0px)-var(--bar-h,0px)))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg bg-paper text-ink shadow-card">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 border-b border-rule px-5 py-2">
            <h2 tabIndex={-1} className="font-display text-xl">การแจ้งเตือน</h2>
            {unread > 0 && <button type="button" onClick={(e) => { (e.currentTarget.previousElementSibling as HTMLElement).focus(); void read() }} className="min-h-11 font-medium underline">อ่านแล้วทั้งหมด</button>}
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {list.isPending && <p role="status" className="px-5 py-6 text-ink-soft">กำลังโหลด…</p>}
            {list.isError && !list.data && <div className="p-5"><FormError code="network_error" /></div>}
            {list.data?.length === 0 && <p className="px-5 py-6 text-ink-soft">ยังไม่มีการแจ้งเตือน</p>}
            {list.data && list.data.length > 0 && <NotificationList items={list.data.slice(0, 5)} onOpen={(n) => { close(); if (!n.is_read) void read(n.id) }} />}
          </div>
          <Link to="/notifications" onClick={close} className="grid min-h-12 shrink-0 place-items-center border-t border-rule font-medium hover:bg-surface focus-visible:-outline-offset-3">ดูทั้งหมด</Link>
        </div>
      )}
    </div>
  )
}
