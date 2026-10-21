import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'

export type SearchHit =
  | { kind: 'person'; title: string; subtitle: string | null; slug: string }
  | { kind: 'institution'; title: string; institution_id: string }

export const MIN_QUERY = 2 // same rule as search_public (0007)

/** Home-page search (0007 search_public): only "เปิดให้ทุกคน" people and approved institutions. */
export async function searchPublic(q: string): Promise<SearchHit[]> {
  if (q.trim().length < MIN_QUERY) return []
  if (DEMO) return demo.search(q)
  const { data, error } = await supabase.rpc('search_public', { q })
  if (error) throw error
  return data.flatMap((r): SearchHit[] => {
    if (r.kind === 'person' && r.slug) return [{ kind: 'person', title: r.title, subtitle: r.subtitle, slug: r.slug }]
    if (r.kind === 'institution' && r.institution_id) return [{ kind: 'institution', title: r.title, institution_id: r.institution_id }]
    return []
  })
}
