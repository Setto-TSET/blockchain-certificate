import { DEMO, demo } from '../lib/demo'
import { markDataChanged } from '../lib/freshness'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import { callApi } from './api'
import type { CertTemplate } from './certificates'

export type InstStatus = Database['public']['Enums']['inst_status']
export type Institution = { id: string; name: string; address: string; contact_email: string | null; website: string | null; status: InstStatus; approved_at: string | null; logo_url?: string | null; description?: string | null; facebook_url?: string | null
  /** แม่แบบเกียรติบัตร page (0024): pre-fill แม่แบบสำเร็จรูป; null = system default (ทางการ, no ผู้ลงนาม). */
  default_template?: string | null; default_signer_name?: string | null; default_signer_title?: string | null
  /** D-071: set = a ลายเซ็นผู้ลงนาม is saved (private bucket; the path is only a flag for the UI). */
  default_signature_path?: string | null }
export type MyInstitution = { id: string; name: string; status: InstStatus; approved_at: string | null; member_role: Database['public']['Enums']['member_role'] }
export type RegisterInput = { name: string; address: string; contact_email: string; website: string }

export async function listMyInstitutions(userId: string): Promise<MyInstitution[]> {
  if (DEMO) return demo.listMyInstitutions()
  const { data, error } = await supabase
    .from('institution_members')
    .select('member_role, institutions(id, name, status, approved_at)')
    .eq('user_id', userId)
    .eq('status', 'active')
  if (error) throw error
  return data.flatMap((m) => (m.institutions ? [{ ...m.institutions, member_role: m.member_role }] : []))
}

export async function getInstitution(id: string): Promise<Institution | null> {
  if (DEMO) return demo.getInstitution(id)
  const { data, error } = await supabase
    .from('institutions')
    .select('id, name, address, contact_email, website, status, approved_at, logo_url, description, facebook_url, default_template, default_signer_name, default_signer_title, default_signature_path')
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
  markDataChanged()
  if (error) return { ok: false, code: 'internal_error' }
  // RLS filters rows silently: zero rows means no permission, not success.
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, code: 'forbidden' }
}

export type TemplateDefaults = { default_template: CertTemplate | null; default_signer_name: string | null; default_signer_title: string | null }

/** Owner/admin only, through the API (0024: no client UPDATE grant on these columns; the route audits the change). */
/** signature_removed: the saved signer name changed or was cleared, so the server dropped the saved signature (D-071). */
export function saveTemplateDefaults(id: string, d: TemplateDefaults): Promise<Result<TemplateDefaults & { signature_removed: boolean }>> {
  if (DEMO) return demo.saveTemplateDefaults(d)
  return callApi('institution-settings', { institution_id: id, ...d })
}

export function registerInstitution(input: RegisterInput): Promise<Result<{ id: string; status: 'pending' }>> {
  if (DEMO) return demo.registerInstitution(input)
  return callApi('register-institution', input)
}
