import { useQuery, useQueryClient } from '@tanstack/react-query'
import { notifyResult } from '../../lib/notify'
import { listNotifications, markRead, type AppNotification } from '../../services/notifications'
import { isStaff } from '../auth/session'
import { useAuth } from '../auth/useAuth'

/** Shared by the bell and /notifications. Asks again every minute while the tab is visible, and on returning to it. */
export function useNotifications() {
  const { session } = useAuth()
  const uid = session?.user.id ?? ''
  const qc = useQueryClient()
  const key = ['notifications', uid]
  const list = useQuery({
    queryKey: key, queryFn: () => listNotifications(uid), enabled: Boolean(uid),
    refetchInterval: 60_000, refetchOnWindowFocus: 'always', meta: { quiet: true },
  })
  const unread = (list.data ?? []).filter((n) => !n.is_read).length

  const read = async (id?: string) => {
    await qc.cancelQueries({ queryKey: key }) // a poll already on its way would bring the unread mark back
    qc.setQueryData<AppNotification[]>(key, (old) => old?.map((n) => (!id || n.id === id ? { ...n, is_read: true } : n)))
    const r = await markRead(uid, id)
    // Opening one item is its own feedback; report only a failure there.
    if (!r.ok || !id) notifyResult(r, 'ทำเครื่องหมายว่าอ่านแล้วทั้งหมด')
    await qc.invalidateQueries({ queryKey: key })
  }
  return { list, unread, read }
}

/** Links are stored for the /me zone; staff keep the same documents page under /admin. */
export function useNotificationLink() {
  const { profile } = useAuth()
  return (link: string | null) => (link === '/me/documents' && profile && isStaff(profile.role) ? '/admin/documents' : link)
}
