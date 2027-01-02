import { markDataChanged } from '../lib/freshness'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'

/** Signed-in routes that only read; every other one may have saved something, so cached pages must reload. */
const READ_ONLY = new Set(['admin-files', 'certificate-file', 'record-export', 'system-status', 'wallet-history'])

/** POST to an apps/api route with the current session token. Errors come back as message codes, never raw text. */
export function callApi<T>(route: string, body: unknown): Promise<Result<T>> {
  return post<T>(route, JSON.stringify(body), { 'content-type': 'application/json' })
}

/** Multipart POST (file uploads). The browser sets the multipart boundary itself. */
export function callApiForm<T>(route: string, form: FormData): Promise<Result<T>> {
  return post<T>(route, form, {})
}

/** Public routes (verify-certificate, public-portfolio): no session needed and none is sent. */
export function callPublicApi<T>(route: string, body: unknown): Promise<Result<T>> {
  return send<T>(route, JSON.stringify(body), { 'content-type': 'application/json' })
}

export function callPublicApiForm<T>(route: string, form: FormData): Promise<Result<T>> {
  return send<T>(route, form, {})
}

/** Authenticated POST that answers with a file (e.g. a PDF preview). Errors still come back as `{ error: code }` JSON. */
export async function callApiBlob(route: string, body: unknown): Promise<Result<Blob>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ok: false, code: 'unauthorized' }
  return sendBlob(route, body, { authorization: `Bearer ${token}` })
}

/** The same without a session (original-file). */
export const callPublicApiBlob = (route: string, body: unknown, signal?: AbortSignal) => sendBlob(route, body, {}, signal)

async function sendBlob(route: string, body: unknown, headers: Record<string, string>, signal?: AbortSignal): Promise<Result<Blob>> {
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/${route}`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal,
    })
  } catch {
    return { ok: false, code: 'network_error' }
  }
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { error?: string } | null
    return { ok: false, code: json?.error ?? 'internal_error' }
  }
  return { ok: true, data: await res.blob() }
}

async function post<T>(route: string, body: BodyInit, headers: Record<string, string>): Promise<Result<T>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ok: false, code: 'unauthorized' }
  const r = await send<T>(route, body, { ...headers, authorization: `Bearer ${token}` })
  // Also after an error: the server may have saved part of the work (or the answer was lost).
  if (!READ_ONLY.has(route)) markDataChanged()
  return r
}

async function send<T>(route: string, body: BodyInit, headers: Record<string, string>): Promise<Result<T>> {
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/${route}`, { method: 'POST', headers, body })
  } catch {
    return { ok: false, code: 'network_error' }
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || json === null) return { ok: false, code: json?.error ?? 'internal_error' }
  return { ok: true, data: json }
}

/**
 * Multipart POST that reports upload progress (0–100) — fetch() cannot, so this one uses XMLHttpRequest.
 * Progress reaches 100 when the bytes are sent; the server still scans the file before it answers.
 */
export async function callApiFormProgress<T>(route: string, form: FormData, onProgress: (pct: number) => void): Promise<Result<T>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ok: false, code: 'unauthorized' }
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${import.meta.env.VITE_API_URL ?? ''}/api/${route}`)
    xhr.setRequestHeader('authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100))) }
    xhr.onloadend = markDataChanged
    xhr.onload = () => {
      let json: (T & { error?: string }) | null = null
      try { json = JSON.parse(xhr.responseText) as T & { error?: string } } catch { /* not JSON */ }
      if (xhr.status < 200 || xhr.status >= 300 || json === null) resolve({ ok: false, code: json?.error ?? 'internal_error' })
      else { onProgress(100); resolve({ ok: true, data: json }) }
    }
    xhr.onerror = () => resolve({ ok: false, code: 'network_error' })
    xhr.ontimeout = () => resolve({ ok: false, code: 'network_error' })
    xhr.send(form)
  })
}
