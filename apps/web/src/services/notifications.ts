import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'

export type AppNotification = { id: string; title: string; body: string | null; link: string | null; is_read: boolean; created_at: string | null }

/** ponytail: the bell and the page share the newest 50, and the badge counts unread ones among them; add paging if anyone gets more. */
export const NOTIFICATION_LIMIT = 50

/** RLS "own read" returns only the signed-in person's rows. */
export async function listNotifications(userId: string): Promise<AppNotification[]> {
  if (DEMO) return demo.listNotifications()
  const { data, error } = await supabase
    .from('notifications')
    .select('id, title, body, link, is_read, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(NOTIFICATION_LIMIT)
  if (error) throw error
  return data
}

/** One notification, or every unread one when no id is given. The database lets a person change only is_read, on their own rows. */
export async function markRead(userId: string, id?: string): Promise<Result> {
  if (DEMO) return demo.markRead(id)
  let q = supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false)
  if (id) q = q.eq('id', id)
  const { error } = await q
  return error ? { ok: false, code: 'internal_error' } : { ok: true, data: undefined }
}
