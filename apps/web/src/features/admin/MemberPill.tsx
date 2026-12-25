import { StatusPill, type StatusMark } from '../../components/ui/StatusPill'
import { MEMBER_STATUS_LABEL, memberStatus, type MemberStatus } from '../../lib/memberStatus'
import type { AdminUser } from '../../services/admin'

const MARK: Record<MemberStatus, StatusMark> = { verified: 'ok', pending: 'wait', rejected: 'bad', suspended: 'bad' }

export function MemberPill({ user }: { user: AdminUser }) {
  const status = memberStatus(user)
  return status ? <StatusPill mark={MARK[status]}>{MEMBER_STATUS_LABEL[status]}</StatusPill> : <StatusPill mark="none">ยังไม่ผ่านการยืนยัน</StatusPill>
}
