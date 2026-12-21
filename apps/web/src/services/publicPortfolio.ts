import { DEMO, demo } from '../lib/demo'
import type { Result } from '../features/auth/session'
import { callPublicApi } from './api'

// Shape of POST /api/public-portfolio (docs/api.md): an allow-list; address/phone/email only when the owner opted in (D-042, D-070).
export type PublicPortfolio = {
  profile: {
    first_name: string | null; last_name: string | null; role: string; bio: string | null; skills: string[]
    university: string | null; education_level: string | null; position: string | null; avatar_url?: string | null
    address?: string | null; phone?: string | null; email?: string | null; verified?: boolean; verified_by_label?: string | null
  }
  certificates: { id: string; activity_name: string; institution_name: string; issued_at: string | null; expires_at: string | null }[]
  items: { id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string; url: string }[]
}

export function loadPublicPortfolio(slug: string): Promise<Result<PublicPortfolio>> {
  if (DEMO) return demo.publicPortfolio(slug)
  return callPublicApi('public-portfolio', { slug })
}
