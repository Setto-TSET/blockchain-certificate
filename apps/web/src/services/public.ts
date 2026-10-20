import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'

/** Reads for visitors without an account (D-030). Only the safe columns migration 0007 exposes. */
type EducationLevel = Database['public']['Enums']['education_level']
export type PublicInstitution = { id: string; name: string; address: string; contact_email: string | null; website: string | null; logo_url: string | null; approved_at: string | null }
export type PublicPerson = { slug: string; first_name: string | null; last_name: string | null; education_level: EducationLevel | null; university: string | null; position: string | null; cert_count: number }
export type PublicPortfolio = {
  first_name: string | null; last_name: string | null; bio: string | null; skills: string[] | null
  university: string | null; education_level: EducationLevel | null; position: string | null
  certificates: { id: string; activity_name: string; issued_at: string | null; institution_id: string; institution_name: string }[]
  works: { title: string | null; mime_type: string | null; created_at: string | null }[]
}

const INST_COLUMNS = 'id, name, address, contact_email, website, logo_url, approved_at'

/** Approved institutions, newest first. Blank query = all (up to 24). */
export async function listInstitutions(query = ''): Promise<PublicInstitution[]> {
  if (DEMO) return demo.listPublicInstitutions(query)
  let req = supabase.from('institutions').select(INST_COLUMNS).eq('status', 'approved').order('approved_at', { ascending: false }).limit(24)
  const q = query.trim().replace(/[%_\\,()]/g, '')
  if (q) req = req.ilike('name', `%${q}%`)
  const { data, error } = await req
  if (error) throw error
  return data
}

export async function getPublicInstitution(id: string): Promise<PublicInstitution | null> {
  if (DEMO) return demo.getPublicInstitution(id)
  const { data, error } = await supabase.from('institutions').select(INST_COLUMNS).eq('id', id).eq('status', 'approved').maybeSingle()
  if (error) throw error
  return data
}

/** People who made their portfolio public. Blank query = most recently updated. */
export async function searchPeople(query = ''): Promise<PublicPerson[]> {
  if (DEMO) return demo.searchPeople(query)
  const { data, error } = await supabase.rpc('search_public_profiles', { p_query: query })
  if (error) throw error
  return data as PublicPerson[]
}

/** Shared portfolio by slug; null when the slug is unknown or the owner set it to private. */
export async function getPublicPortfolio(slug: string): Promise<PublicPortfolio | null> {
  if (DEMO) return demo.getPublicPortfolio(slug)
  const { data, error } = await supabase.rpc('get_public_portfolio', { p_slug: slug })
  if (error) throw error
  return data as PublicPortfolio | null
}

export const fullName = (p: { first_name: string | null; last_name: string | null }) => [p.first_name, p.last_name].filter(Boolean).join(' ')
