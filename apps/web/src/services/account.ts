import { DEMO } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import { callApi } from './api'
import { updateProfile } from './profile'

// /me/settings (PROJECT_PLAN §8 settings). 2FA and deletion go through apps/api `account-settings` (reauth, service role,
// migration 0025); the email preference is a plain RLS update of the user's own row.

export function setTwoFactor(enabled: boolean): Promise<Result<{ two_factor_enabled: boolean }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('account-settings', { action: 'two_factor', enabled })
}

export function setNotifyEmail(userId: string, on: boolean): Promise<Result> {
  return updateProfile(userId, { notify_email: on })
}

/** Soft-deletes the caller's own account, the same deletion staff use (ban + deleted_at). */
export function deleteMyAccount(confirmEmail: string): Promise<Result<{ user_id: string; deleted: boolean }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('account-settings', { action: 'delete', confirm_email: confirmEmail })
}

// Columns picked one by one: what the person can already see about themselves, without internal keys (idempotency, who
// deleted a file, storage paths) and nothing about anyone else. RLS limits every query to the caller's own rows anyway.
const PROFILE_COLS = 'id, email, role, first_name, last_name, phone, address, bio, skills, university, education_level, position, visibility, share_slug, notify_email, two_factor_enabled, verified_at, verified_by_label, consent_at, consent_version, created_at, updated_at'
const ITEM_COLS = 'id, title, mime_type, size_bytes, doc_hash, is_public, review_status, reviewed_at, reviewed_by_label, review_note, certificate_id, created_at, deleted_at'
const CERT_COLS = 'id, cert_uid, activity_name, category, description, status, institution_id, issued_at, expires_at, revoked_at, revoke_reason, doc_hash, ipfs_cid, tx_hash_issue, tx_hash_revoke, contract_address, created_at'
const MEMBER_COLS = 'institution_id, member_role, status, department, joined_at, created_at'
const NOTIF_COLS = 'id, type, title, body, link, is_read, created_at'

export type MyDataExport = {
  exported_at: string
  profile: Record<string, unknown> | null
  portfolio_items: Record<string, unknown>[]
  certificates: Record<string, unknown>[]
  memberships: Record<string, unknown>[]
  notifications: Record<string, unknown>[]
}

/** "ส่งออกข้อมูลของฉัน": everything RLS already lets this user read about themselves, as one JSON document. */
export async function exportMyData(userId: string): Promise<Result<MyDataExport>> {
  if (DEMO) return { ok: false, code: 'demo_unavailable' }
  try {
    const [profile, items, certs, members, notifs] = await Promise.all([
      supabase.from('profiles').select(PROFILE_COLS).eq('id', userId).maybeSingle(),
      supabase.from('portfolio_items').select(ITEM_COLS).eq('student_id', userId).order('created_at'),
      supabase.from('certificates').select(CERT_COLS).eq('student_id', userId).order('created_at'),
      supabase.from('institution_members').select(MEMBER_COLS).eq('user_id', userId).order('created_at'),
      supabase.from('notifications').select(NOTIF_COLS).eq('user_id', userId).order('created_at'),
    ])
    if (profile.error || items.error || certs.error || members.error || notifs.error) return { ok: false, code: 'internal_error' }
    return {
      ok: true,
      data: {
        exported_at: new Date().toISOString(),
        profile: profile.data,
        portfolio_items: items.data,
        certificates: certs.data,
        memberships: members.data,
        notifications: notifs.data,
      },
    }
  } catch {
    return { ok: false, code: 'network_error' }
  }
}

export function downloadJson(filename: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
