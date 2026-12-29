import { Link } from 'react-router-dom'
import { thaiDateTime } from '../../lib/format'
import type { AppNotification } from '../../services/notifications'
import { useNotificationLink } from './useNotifications'

const row = 'flex w-full gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-surface focus-visible:-outline-offset-3'

/** The same rows in the bell panel and on /notifications. Unread = filled dot and heavier title, and said in words for screen readers. */
export function NotificationList({ items, onOpen }: { items: AppNotification[]; onOpen: (n: AppNotification) => void }) {
  const linkOf = useNotificationLink()
  return (
    <ul className="stagger divide-y divide-rule">
      {items.map((n) => {
        const link = linkOf(n.link)
        const open = () => onOpen(n)
        const content = (
          <>
            <span aria-hidden="true" className={`mt-2 size-3 shrink-0 rounded-full ${n.is_read ? '' : 'border border-field bg-brand'}`} />
            <span className="flex min-w-0 flex-col">
              <span className={n.is_read ? '' : 'font-semibold'}>{!n.is_read && <span className="sr-only">ยังไม่อ่าน: </span>}{n.title}</span>
              {n.body && <span className="wrap-anywhere text-ink-soft">{n.body}</span>}
              <span className="tabular text-ink-soft">{thaiDateTime(n.created_at)}</span>
            </span>
          </>
        )
        return (
          // An unlinked row stops being a button once read: its item keeps the focus.
          <li key={n.id} tabIndex={link ? undefined : -1} className="focus-visible:-outline-offset-3">
            {link ? <Link to={link} onClick={open} className={row}>{content}</Link>
              : n.is_read ? <div className="flex gap-3 px-5 py-4">{content}</div>
                : <button type="button" onClick={(e) => { e.currentTarget.parentElement?.focus(); open() }} className={row}>{content}</button>}
          </li>
        )
      })}
    </ul>
  )
}
