import type { Result } from '../auth/session'
import { addShareSlug, newShareSlug, updateProfile, type ProfilePatch } from '../../services/profile'

/** Makes the folder's first link if it has none (a taken code is tried once more), then saves `patch`. */
export async function saveWithNewLink(userId: string, patch: ProfilePatch): Promise<Result> {
  let r = await addShareSlug(userId, newShareSlug())
  if (!r.ok && r.code === 'conflict') r = await addShareSlug(userId, newShareSlug())
  return r.ok && Object.keys(patch).length > 0 ? updateProfile(userId, patch) : r
}
