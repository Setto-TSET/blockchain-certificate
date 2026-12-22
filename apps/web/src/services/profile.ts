import { DEMO, demo } from '../lib/demo'
import { markDataChanged } from '../lib/freshness'
import { supabase } from '../lib/supabase'
import type { Profile, Result } from '../features/auth/session'

export type ProfilePatch = Partial<Pick<Profile,
  'first_name' | 'last_name' | 'address' | 'phone' | 'privacy' | 'bio' | 'skills' | 'university' | 'education_level' | 'position' | 'visibility' | 'share_slug' | 'notify_email'>>

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<Result> {
  if (DEMO) return demo.updateProfile(patch)
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select('id')
  markDataChanged()
  if (error) return { ok: false, code: error.code === '23505' ? 'conflict' : error.code === '23514' ? 'invalid_input' : 'internal_error' }
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, code: 'forbidden' }
}

/** 10 chars [a-z0-9], the format the DB enforces (0006). Random so nobody can claim a name-like link. */
export function newShareSlug(): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => abc[b % abc.length]).join('')
}
