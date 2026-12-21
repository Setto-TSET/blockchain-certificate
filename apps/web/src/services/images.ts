import { DEMO, demo } from '../lib/demo'
import type { Result } from '../features/auth/session'
import { callApi, callApiForm } from './api'

// D-040: profile photo / institution logo. Server scans the bytes (PNG/JPEG ≤ 2 MB) and stores them in a public bucket.
export type ImageKind = { kind: 'avatar' } | { kind: 'institution_logo'; institution_id: string } | { kind: 'cert_background'; institution_id: string }
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export function uploadImage(target: ImageKind, file: File): Promise<Result<{ url: string }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  const form = new FormData()
  form.append('file', file)
  form.append('kind', target.kind)
  if (target.kind !== 'avatar') form.append('institution_id', target.institution_id)
  return callApiForm('upload-image', form)
}

export function removeImage(target: ImageKind): Promise<Result<{ url: null }>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'demo_unavailable' })
  return callApi('upload-image', { ...target, remove: true })
}

/**
 * D-071 ลายเซ็นผู้ลงนาม: PNG with the background already removed (signatureImage.ts). Private bucket on the server;
 * needs a saved default signer (signer_required). The API answers image_too_large with the 2 MB photo wording, so the
 * signature's own 512 KB message is used instead.
 */
export async function uploadSignature(institutionId: string, png: Blob): Promise<Result<{ signature_path: string }>> {
  if (DEMO) return demo.saveSignature(institutionId)
  const form = new FormData()
  form.append('file', new File([png], 'signature.png', { type: 'image/png' }))
  form.append('kind', 'institution_signature')
  form.append('institution_id', institutionId)
  const r = await callApiForm<{ signature_path: string }>('upload-image', form)
  return !r.ok && r.code === 'image_too_large' ? { ok: false, code: 'signature_too_large' } : r
}

export function removeSignature(institutionId: string): Promise<Result<{ signature_path: null }>> {
  if (DEMO) return demo.removeSignature()
  return callApi('upload-image', { kind: 'institution_signature', institution_id: institutionId, remove: true })
}
