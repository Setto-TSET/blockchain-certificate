import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'

/** POST to an apps/api route with the current session token. Errors come back as message codes, never raw text. */
export async function callApi<T>(route: string, body: unknown): Promise<Result<T>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ok: false, code: 'unauthorized' }
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  } catch {
    return { ok: false, code: 'network_error' }
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || json === null) return { ok: false, code: json?.error ?? 'internal_error' }
  return { ok: true, data: json }
}
