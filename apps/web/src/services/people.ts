import { DEMO, demoFixtures } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { CertStatus } from './certificates'

export type PersonDoc = { id: string; activity_name: string; status: CertStatus; ipfs_cid: string | null; mime_type: string | null }
export type Person = { user_id: string; name: string; avatar_url: string | null; university: string | null; verified: boolean; verified_by_label?: string | null; docs: PersonDoc[] }

const isDoc = (v: unknown): v is PersonDoc =>
  typeof v === 'object' && v !== null && typeof (v as PersonDoc).id === 'string' && typeof (v as PersonDoc).activity_name === 'string'

/** Book fig 15: students tied to the institution (members + recipients), via the staff-only RPC (0015). */
export async function listInstitutionPeople(instId: string): Promise<Person[]> {
  if (DEMO) {
    return demoFixtures.people().filter((p) => p.membership?.member_role === 'member' || p.profile.role === 'learner').map((p) => ({
      user_id: p.profile.id, name: `${p.profile.first_name ?? ''} ${p.profile.last_name ?? ''}`.trim(), avatar_url: p.profile.avatar_url,
      university: p.profile.university, verified: true,
      docs: demoFixtures.issued().filter((c) => c.student_email === p.profile.email && c.status === 'verified')
        .map((c) => ({ id: c.id, activity_name: c.activity_name, status: c.status, ipfs_cid: null, mime_type: 'application/pdf' })),
    }))
  }
  const { data, error } = await supabase.rpc('institution_people', { inst: instId })
  if (error) throw error
  return data.map((r) => ({ ...r, docs: Array.isArray(r.docs) ? r.docs.filter(isDoc) : [] }))
}
