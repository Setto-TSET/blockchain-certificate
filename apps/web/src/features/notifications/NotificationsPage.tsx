import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { usePageTitle } from '../../lib/usePageTitle'
import { NOTIFICATION_LIMIT } from '../../services/notifications'
import { PublicShell } from '../public/PublicShell'
import { NotificationList } from './NotificationList'
import { useNotifications } from './useNotifications'

/** /notifications (PROJECT_PLAN §11.3): one page for every role, outside the three zones like the home page. */
export function NotificationsPage() {
  usePageTitle('การแจ้งเตือน')
  const { list, unread, read } = useNotifications()
  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <PageHeader title="การแจ้งเตือน" lead={unread > 0 ? `ยังไม่อ่าน ${unread} รายการ` : undefined}
          actions={unread > 0 && <Button variant="secondary" onClick={(e) => {
            // This button goes away once all are read.
            const h1 = e.currentTarget.closest('section')?.querySelector('h1')
            if (h1) { h1.tabIndex = -1; h1.focus() }
            void read()
          }}>อ่านแล้วทั้งหมด</Button>} />
        {list.isPending && <SkeletonRows />}
        {list.isError && !list.data && <FormError code="network_error" />}
        {list.data?.length === 0 && <EmptyState title="ยังไม่มีการแจ้งเตือน">เมื่อได้รับเกียรติบัตร หรือคำขอของคุณมีผลแล้ว ระบบจะแจ้งที่นี่</EmptyState>}
        {list.data && list.data.length > 0 && (
          <div className="overflow-hidden rounded-lg bg-paper shadow-card">
            <NotificationList items={list.data} onOpen={(n) => { if (!n.is_read) void read(n.id) }} />
          </div>
        )}
        {list.data?.length === NOTIFICATION_LIMIT && <p className="text-ink-soft">แสดง {NOTIFICATION_LIMIT} รายการล่าสุด</p>}
      </section>
    </PublicShell>
  )
}
