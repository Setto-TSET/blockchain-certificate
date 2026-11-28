import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import { callApi } from './api'

export type InstStatus = Database['public']['Enums']['inst_status']
export type Institution = { id: string; name: string; address: string; contact_email: string | null; website: string | null; status: InstStatus; logo_url?: string | null; description?: string | null; facebook_url?: string | null }
export type MyInstitution = { id: string; name: string; status: InstStatus; member_role: Database['public']['Enums']['member_role'] }
export type RegisterInput = { name: string; address: string; contact_email: string; website: string }

export async function listMyInstitutions(userId: string): Promise<MyInstitution[]> {
  if (DEMO) return demo.listMyInstitutions()
  const { data, error } = await supabase
    .from('institution_members')
    .select('member_role, institutions(id, name, status)')
    .eq('user_id', userId)
    .eq('status', 'active')
  if (error) throw error
  return data.flatMap((m) => (m.institutions ? [{ ...m.institutions, member_role: m.member_role }] : []))
}

export async function getInstitution(id: string): Promise<Institution | null> {
  if (DEMO) return demo.getInstitution(id)
  const { data, error } = await supabase
    .from('institutions')
    .select('id, name, address, contact_email, website, status, logo_url, description, facebook_url')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export type InstitutionProfilePatch = { contact_email: string; website: string; description: string; facebook_url: string }

/** D-013 + D-042: contact details and the book's profile fields (summary, Facebook) are client-editable; name/address go through review. */
export async function updateInstitutionContact(id: string, patch: InstitutionProfilePatch): Promise<Result> {
  if (DEMO) return demo.updateInstitutionContact(patch)
  const { data, error } = await supabase
    .from('institutions')
    .update({ contact_email: patch.contact_email || null, website: patch.website || null, description: patch.description || null, facebook_url: patch.facebook_url || null })
    .eq('id', id)
    .select('id')
  if (error) return { ok: false, code: 'internal_error' }
  // RLS filters rows silently: zero rows means no permission, not success.
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, code: 'forbidden' }
}

export function registerInstitution(input: RegisterInput): Promise<Result<{ id: string; status: 'pending' }>> {
  if (DEMO) return demo.registerInstitution(input)
  return callApi('register-institution', input)
}
