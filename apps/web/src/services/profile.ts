import { DEMO, demo } from '../lib/demo'
import { markDataChanged } from '../lib/freshness'
import { supabase } from '../lib/supabase'
import type { Profile, Result } from '../features/auth/session'

export type ProfilePatch = Partial<Pick<Profile,
  'first_name' | 'last_name' | 'address' | 'phone' | 'privacy' | 'bio' | 'skills' | 'university' | 'education_level' | 'position' | 'visibility' | 'notify_email'>>

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<Result> {
  if (DEMO) return demo.updateProfile(patch)
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select('id')
  markDataChanged()
  if (error) return { ok: false, code: error.code === '23505' ? 'conflict' : error.code === '23514' ? 'invalid_input' : 'internal_error' }
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, code: 'forbidden' }
}

/** The only way a share link is written: where there is none. A tab loaded before the link was made cannot replace it,
 *  so links already sent keep working. No row changed means one exists already. */
export async function addShareSlug(userId: string, slug: string): Promise<Result> {
  if (DEMO) return demo.addShareSlug(slug)
  const { error } = await supabase.from('profiles').update({ share_slug: slug }).eq('id', userId).is('share_slug', null).select('id')
  markDataChanged()
  if (error) return { ok: false, code: error.code === '23505' ? 'conflict' : 'internal_error' }
  return { ok: true, data: undefined }
}

/** 10 chars [a-z0-9], the format the DB enforces (0006). Random so nobody can claim a name-like link. */
export function newShareSlug(): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => abc[b % abc.length]).join('')
}
