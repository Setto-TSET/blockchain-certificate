import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { StatCard } from '../../components/ui/StatCard'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { DirectoryShowcase } from '../public/DirectoryShowcase'
import { SearchBox } from '../public/directory'
import { useAuth } from '../auth/useAuth'

/** /me/dashboard: the signed-in home — a short summary of my portfolio, then other people's portfolios and member institutions as portrait cards. */
export function MeDashboardPage() {
  const { profile } = useAuth()
  const userId = profile?.id ?? ''
  const certs = useQuery({ queryKey: ['received', userId], queryFn: () => listReceived(userId), enabled: Boolean(userId) })
  const items = useQuery({ queryKey: ['portfolio', userId], queryFn: () => listPortfolio(userId), enabled: Boolean(userId) })

  const verified = (certs.data ?? []).filter((c) => c.status === 'verified').length

  return (
    <section className="flex flex-col gap-12">
      <header className="flex flex-col gap-6">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">สวัสดี, {profile?.first_name ?? ''}</SectionLabel>
        <div className="grid gap-5 sm:grid-cols-3">
          <StatCard tone="brand" label="เกียรติบัตรที่ตรวจสอบได้" value={verified} note={<Link to="../documents" relative="path" className="underline">ดูแฟ้มสะสมผลงาน</Link>} />
          <StatCard label="ผลงานที่อัปโหลด" value={items.data?.length ?? 0} note={<Link to="../upload" relative="path" className="underline">อัปโหลดผลงาน</Link>} />
          <StatCard tone="dark" label="ความเป็นส่วนตัวของแฟ้ม" value={profile?.visibility === 'public' ? 'ทุกคน' : profile?.visibility === 'link_only' ? 'มีลิงก์' : 'เฉพาะฉัน'} note={<Link to="../profile" relative="path" className="underline">ตั้งค่าความเป็นส่วนตัว</Link>} />
        </div>
        <SearchBox />
      </header>

      <DirectoryShowcase excludeSlug={profile?.share_slug} />
    </section>
  )
}
