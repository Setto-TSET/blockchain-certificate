import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'

/** Reads for visitors without an account (D-031). Only the safe columns migration 0008 exposes. */
type EducationLevel = Database['public']['Enums']['education_level']
export type PublicInstitution = { id: string; name: string; address: string; contact_email: string | null; website: string | null; logo_url: string | null; approved_at: string | null }
export type PublicPerson = { slug: string; first_name: string | null; last_name: string | null; education_level: EducationLevel | null; university: string | null; position: string | null; cert_count: number; avatar_url?: string | null; skills?: string[] | null; verified?: boolean; verified_by_label?: string | null }

const INST_COLUMNS = 'id, name, address, contact_email, website, logo_url, approved_at'

/** Approved institutions, newest first. Blank query = all (up to 24). */
export async function listInstitutions(query = ''): Promise<PublicInstitution[]> {
  if (DEMO) return demo.listPublicInstitutions(query)
  let req = supabase.from('institutions').select(INST_COLUMNS).eq('status', 'approved').eq('is_platform', false).order('approved_at', { ascending: false }).limit(24)
  const q = query.trim().replace(/[%_\\,()]/g, '')
  if (q) req = req.ilike('name', `%${q}%`)
  const { data, error } = await req
  if (error) throw error
  return data
}

export async function getPublicInstitution(id: string): Promise<PublicInstitution | null> {
  if (DEMO) return demo.getPublicInstitution(id)
  const { data, error } = await supabase.from('institutions').select(INST_COLUMNS).eq('id', id).eq('status', 'approved').maybeSingle()
  if (error && error.code !== '22P02') throw error // 22P02: what is in the address is not an id
  return data
}

/** People who made their portfolio public. Blank query = most recently updated. */
export async function searchPeople(query = ''): Promise<PublicPerson[]> {
  if (DEMO) return demo.searchPeople(query)
  const { data, error } = await supabase.rpc('search_public_profiles', { p_query: query })
  if (error) throw error
  return data as PublicPerson[]
}


export const fullName = (p: { first_name: string | null; last_name: string | null }) => [p.first_name, p.last_name].filter(Boolean).join(' ') || 'ไม่เปิดเผยชื่อ'
