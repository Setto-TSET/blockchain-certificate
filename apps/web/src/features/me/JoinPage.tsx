import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router-dom'
import { FullPageLoading } from '../../components/FullPageLoading'
import { Chain } from '../../components/ui/Chain'
import { FormError } from '../../components/ui/FormError'
import { MEMBER_ROLE_LABEL } from '../../lib/labels'
import { acceptInvitation } from '../../services/members'
import { useAuth } from '../auth/useAuth'
import { H1 } from '../public/PublicChrome'
import { PublicShell } from '../public/PublicShell'

/** /join/:code (PROJECT_PLAN §8): accept an invitation; not signed in → sign in first, then come back here. */
export function JoinPage() {
  const { code = '' } = useParams()
  const { session, loading } = useAuth()
  const q = useQuery({
    queryKey: ['join', code, session?.user.id],
    queryFn: () => acceptInvitation(code),
    enabled: Boolean(session),
    retry: false,
    staleTime: Infinity,
  })

  if (loading) return <FullPageLoading />
  if (!session) return <Navigate to="/login" replace state={{ from: `/join/${code}` }} />

  return (
    <PublicShell>
      <h1 className={H1}>เข้าร่วมสถาบัน</h1>
      {q.isPending && <p role="status" className="flex items-center gap-3 text-lg"><Chain /><span>กำลังตรวจสอบรหัสเชิญ…</span></p>}
      {q.isError && <FormError code="network_error" />}
      {q.data && !q.data.ok && (
        <div className="flex flex-col gap-4">
          <FormError code={q.data.code} />
          <Link to="/me/institutions" className="self-start font-medium underline">ไปที่สถาบันของฉัน</Link>
        </div>
      )}
      {q.data?.ok && (
        <div className="flex max-w-2xl flex-col gap-4 rounded-lg bg-paper p-6 shadow-card md:p-8">
          <p className="text-2xl font-medium">{q.data.data.already ? 'คุณเป็นสมาชิกของสถาบันนี้อยู่แล้ว' : 'เข้าร่วมสถาบันแล้ว'}</p>
          <p className="text-lg">{q.data.data.institution_name} · บทบาท {MEMBER_ROLE_LABEL[q.data.data.member_role]}</p>
          {/* Memberships load with the session; a full load picks up the new institution in the menu. */}
          <a href={`/institution/${q.data.data.institution_id}/dashboard`} className="inline-flex min-h-12 items-center self-start rounded-full bg-primary px-6 font-medium text-on-primary">ไปที่สถาบัน</a>
        </div>
      )}
    </PublicShell>
  )
}
