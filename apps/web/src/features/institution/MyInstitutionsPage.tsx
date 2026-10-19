import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { INST_STATUS_LABEL, MEMBER_ROLE_LABEL } from '../../lib/labels'
import { listMyInstitutions } from '../../services/institutions'
import { useAuth } from '../auth/useAuth'

export function MyInstitutionsPage() {
  const { session } = useAuth()
  const userId = session?.user.id ?? ''
  const q = useQuery({ queryKey: ['my-institutions', userId], queryFn: () => listMyInstitutions(userId), enabled: Boolean(userId) })
  const ownsActive = q.data?.some((i) => i.member_role === 'owner' && i.status !== 'suspended') ?? false

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">สถาบันของฉัน</h1>
      {q.isPending && <p>กำลังโหลด…</p>}
      {q.isError && <FormError code="network_error" />}
      {q.data?.length === 0 && <p>คุณยังไม่ได้อยู่ในสถาบันใด</p>}
      <ul className="flex flex-col gap-3">
        {q.data?.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4 shadow-card">
            <div>
              <p className="font-semibold">{i.name}</p>
              <p className="text-ink-soft">{MEMBER_ROLE_LABEL[i.member_role]} · {INST_STATUS_LABEL[i.status]}</p>
            </div>
            <Link to={`/institution/${i.id}/dashboard`} className="inline-flex min-h-11 items-center underline">เปิดสถาบัน</Link>
          </li>
        ))}
      </ul>
      {!ownsActive && q.isSuccess && (
        <Link to="/institution/register" className="inline-flex min-h-11 w-fit items-center rounded-md bg-ink px-4 text-surface">ลงทะเบียนสถาบัน</Link>
      )}
    </section>
  )
}
