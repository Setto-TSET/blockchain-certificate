import { PageHeader } from '../../components/ui/PageHeader'
import { DirectoryShowcase } from '../public/DirectoryShowcase'
import { SearchBox } from '../public/directory'
import { useAuth } from '../auth/useAuth'

/** /me/dashboard — book fig 24: หน้าหลัก with search, member institutions and other students as cards. */
export function MeDashboardPage() {
  const { profile } = useAuth()
  return (
    <section className="flex flex-col gap-10">
      <PageHeader title="หน้าหลัก" lead={profile?.first_name ? `สวัสดี ${profile.first_name}` : undefined} />
      <SearchBox />
      <DirectoryShowcase excludeSlug={profile?.share_slug} book />
    </section>
  )
}
