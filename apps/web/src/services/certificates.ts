import { DEMO, demo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import { callApi } from './api'

export type CertStatus = Database['public']['Enums']['cert_status']
export type CertCategory = Database['public']['Enums']['cert_category']
export type IssuedCert = { id: string; recipient_name: string; student_email: string | null; activity_name: string; status: CertStatus; issued_at: string | null; created_at: string | null }
export type IssueInput = {
  institution_id: string; recipient_name: string; activity_name: string; description?: string
  student_email: string; category?: CertCategory; expires_at?: string; idempotency_key: string
}
export type IssueResult = { id: string; cert_uid: string; status: CertStatus; tx_hash: string | null; cid: string | null }

export const PAGE_SIZE = 20

/** RLS decides the rows: institution admins see all of the institution's, issuers only their own (§8 `issued`). */
export async function listIssued(institutionId: string, page: number): Promise<{ rows: IssuedCert[]; total: number }> {
  if (DEMO) return demo.listIssued(page, PAGE_SIZE)
  const from = page * PAGE_SIZE
  const { data, error, count } = await supabase
    .from('certificates')
    .select('id, student_email, activity_name, status, issued_at, created_at, metadata', { count: 'exact' })
    .eq('institution_id', institutionId)
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1)
  if (error) throw error
  return {
    total: count ?? 0,
    rows: data.map(({ metadata, ...r }) => ({
      ...r,
      recipient_name: typeof metadata === 'object' && metadata && !Array.isArray(metadata) && typeof metadata.recipient_name === 'string' ? metadata.recipient_name : '',
    })),
  }
}

export const issueCertificate = (input: IssueInput): Promise<Result<IssueResult>> =>
  DEMO ? demo.issueCertificate(input) : callApi('issue-certificate', input)
export const retryCertificate = (certificate_id: string): Promise<Result<IssueResult>> =>
  DEMO ? demo.retryCertificate(certificate_id) : callApi('retry-chain-tx', { certificate_id })
export const revokeCertificate = (certificate_id: string, reason: string): Promise<Result<{ id: string; status: 'revoked'; tx_hash: string | null }>> =>
  DEMO ? demo.revokeCertificate(certificate_id) : callApi('revoke-certificate', { certificate_id, reason })
