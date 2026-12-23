import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import { callApi, callApiBlob, callApiForm } from './api'

export type CertStatus = Database['public']['Enums']['cert_status']
export type CertCategory = Database['public']['Enums']['cert_category']
export type IssuedCert = {
  id: string; recipient_name: string; student_email: string | null; activity_name: string; status: CertStatus; issued_at: string | null; created_at: string | null
  ipfs_cid?: string | null; mime_type?: string | null; revoke_reason?: string | null; revoked_at?: string | null
  /** Set only in the query cache: a revocation was sent and its outcome is not known yet. */
  unconfirmed?: boolean
}
export type IssueInput = {
  institution_id: string; recipient_name: string; activity_name: string; description?: string
  student_email: string; category?: CertCategory; expires_at?: string; idempotency_key: string
  /** System-generated file only (D-050). */
  template?: CertTemplate; signer_name?: string; signer_title?: string
  /** D-073 แบบเกียรติบัตรของสถาบัน: replaces template/signer on the server. */
  custom?: CustomLayout
}
/** D-073: page fractions 0.05–0.95 (x = name centre, y = baseline from the top), size 16–72 pt, colour #rrggbb. */
export type CustomLayout = { background_url: string; name_x: number; name_y: number; name_size: number; name_color: string }
export const CERT_TEMPLATES = ['classic', 'modern', 'minimal', 'award'] as const
export type CertTemplate = (typeof CERT_TEMPLATES)[number]
export type PreviewInput = { institution_id: string; template: CertTemplate; recipient_name?: string; activity_name?: string; signer_name?: string; signer_title?: string; custom?: CustomLayout }
export type IssueResult = { id: string; cert_uid: string; status: CertStatus; tx_hash: string | null; cid: string | null }

export const PAGE_SIZE = 20

/** RLS decides the rows: institution admins see all of the institution's, issuers only their own (§8 `issued`). */
export async function listIssued(
  institutionId: string, page: number, opts: { q?: string; live?: boolean; size?: number } = {},
): Promise<{ rows: IssuedCert[]; total: number }> {
  const size = opts.size ?? PAGE_SIZE
  if (DEMO) return demo.listIssued(page, size, opts)
  const from = page * size
  let query = supabase
    .from('certificates')
    .select(ISSUED_FIELDS, { count: 'exact' })
    .eq('institution_id', institutionId)
  // Search by activity or recipient (book figs 20, 22). PostgREST filter syntax: strip characters that would break it.
  const q = (opts.q ?? '').replace(/[,()*%\\]/g, ' ').trim()
  if (q) query = query.or(`activity_name.ilike.*${q}*,metadata->>recipient_name.ilike.*${q}*`)
  if (opts.live) query = query.in('status', ['verified', 'unclaimed'])
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, from + size - 1)
  if (error) throw error
  return { total: count ?? 0, rows: data.map(toIssued) }
}

const ISSUED_FIELDS = 'id, student_email, activity_name, status, issued_at, created_at, metadata, ipfs_cid, mime_type, revoke_reason, revoked_at'
function toIssued({ metadata, ...r }: Omit<IssuedCert, 'recipient_name'> & { metadata: unknown }): IssuedCert {
  const name = (metadata as { recipient_name?: unknown } | null)?.recipient_name
  return { ...r, recipient_name: typeof name === 'string' ? name : '' }
}

/** PostgREST returns at most 1,000 rows a call (supabase/config.toml max_rows). */
const READ_ROWS = 1000

/**
 * Every certificate of the institution this person may see (RLS: issuers only their own), newest first.
 * Reads oldest first so a certificate issued meanwhile lands at the end and shifts no page. Throws rather than return part of the list.
 * ponytail: fine for a few thousand per institution; group in the database beyond that (spec §5.1).
 */
export async function listAllIssued(institutionId: string): Promise<IssuedCert[]> {
  if (DEMO) return demo.listAllIssued()
  const rows: IssuedCert[] = []
  for (;;) {
    const { data, error, count } = await supabase.from('certificates').select(ISSUED_FIELDS, { count: 'exact' }).eq('institution_id', institutionId)
      .order('created_at', { ascending: true }).order('id', { ascending: true }).range(rows.length, rows.length + READ_ROWS - 1)
    if (error) throw error
    rows.push(...data.map(toIssued))
    if (count !== null && rows.length >= count) return rows.reverse()
    if (count === null || data.length === 0) throw new Error('issued list incomplete')
  }
}

/** Without a file the system renders the PDF; with one, the institution's own file is anchored as-is (book fig 19, D-042). */
export function issueCertificate(input: IssueInput, file?: File): Promise<Result<IssueResult>> {
  if (DEMO) return demo.issueCertificate(input)
  if (!file) return callApi('issue-certificate', input)
  const form = new FormData()
  form.append('file', file)
  form.append('meta', JSON.stringify(input))
  return callApiForm('issue-certificate', form)
}
/** Watermarked PDF sample of a แม่แบบเกียรติบัตร with the institution's name and logo; nothing is saved (D-050). */
export function previewCertificate(input: PreviewInput): Promise<Result<Blob>> {
  if (DEMO) return Promise.resolve({ ok: false, code: 'preview_failed' })
  return callApiBlob('preview-certificate', input)
}
export const retryCertificate = (certificate_id: string): Promise<Result<IssueResult>> =>
  DEMO ? demo.retryCertificate(certificate_id) : callApi('retry-chain-tx', { certificate_id })
export const revokeCertificate = (certificate_id: string, reason: string): Promise<Result<{ id: string; status: 'revoked'; tx_hash: string | null }>> =>
  DEMO ? demo.revokeCertificate(certificate_id) : callApi('revoke-certificate', { certificate_id, reason })
