import type { Result } from '../auth/session'
import { newShareSlug, updateProfile, type ProfilePatch } from '../../services/profile'

/** Saves `patch` with a first link for the folder. Only for a profile without one: links already sent must keep working.
 *  A taken code is tried once more. */
export async function saveWithNewLink(userId: string, patch: ProfilePatch): Promise<Result> {
  const r = await updateProfile(userId, { ...patch, share_slug: newShareSlug() })
  return !r.ok && r.code === 'conflict' ? updateProfile(userId, { ...patch, share_slug: newShareSlug() }) : r
}
