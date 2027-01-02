import { DEMO, demoFixtures } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import { ISSUED_STATUSES } from '../lib/labels'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database'
import type { Result } from '../features/auth/session'
import type { Range } from '../components/ui/RangeFilter'
import { callApi } from './api'
import { actorNames } from './audit'
import { total } from './dashboard'
import { readAll } from './readAll'

// /admin/logs (PROJECT_PLAN §12.14). Staff read each source table through RLS "staff read"; 0010 hides super_admin logins from platform_admin.
const LIMIT = 1000
type TxStatus = Database['public']['Enums']['tx_status']
type CertStatus = Database['public']['Enums']['cert_status']

export type LoginRow = { id: number; created_at: string | null; email: string | null; success: boolean; ip: string | null; user_agent: string | null }
export async function listLogins(since?: string): Promise<LoginRow[]> {
  if (DEMO) return demoStaff.logins()
  let q = supabase.from('login_events').select('id, created_at, email, success, ip, user_agent').order('created_at', { ascending: false }).limit(LIMIT)
  if (since) q = q.gte('created_at', since)
  const { data, error } = await q
  if (error) throw error
  return data.map((r) => ({ ...r, ip: r.ip === null ? null : String(r.ip) }))
}

export type TxRow = { id: string; created_at: string | null; kind: string; tx_hash: string | null; status: TxStatus; gas_used: number | null; attempts: number | null; confirmed_at: string | null }
export async function listChainTxs(since?: string): Promise<TxRow[]> {
  if (DEMO) return demoStaff.chainTxs()
  let q = supabase.from('chain_txs').select('id, created_at, kind, tx_hash, status, gas_used, attempts, confirmed_at').order('created_at', { ascending: false }).limit(LIMIT)
  if (since) q = q.gte('created_at', since)
  const { data, error } = await q
  if (error) throw error
  return data
}

export type CertLogRow = { id: string; created_at: string | null; institution: string; issuer: string; activity_name: string; status: CertStatus }
export async function listCertLog(since?: string): Promise<CertLogRow[]> {
  if (DEMO) return demoStaff.certLog()
  let q = supabase.from('certificates').select('id, created_at, issued_by, activity_name, status, institutions(name)').order('created_at', { ascending: false }).limit(LIMIT)
  if (since) q = q.gte('created_at', since)
  const { data, error } = await q
  if (error) throw error
  const names = await actorNames(data.flatMap((r) => (r.issued_by ? [r.issued_by] : [])))
  return data.map((r) => ({
    id: r.id, created_at: r.created_at, activity_name: r.activity_name, status: r.status,
    institution: r.institutions?.name ?? '—',
    issuer: r.issued_by ? names.get(r.issued_by) ?? '—' : '—',
  }))
}

/** D-082: every log of the site for the super admin, through super_admin_log (0032). Others get no rows. */
export type SiteLogSource = 'all' | 'notification' | 'share' | 'upload' | 'request' | 'job' | 'verify' | 'deletion'
export type SiteLogRow = { id: string; at: string | null; source: string; who: string | null; action: string; target: string | null; status: string | null; meta: Record<string, unknown> }
export async function listSiteLog(source: SiteLogSource, since?: string): Promise<SiteLogRow[]> {
  if (DEMO) return demoStaff.siteLog(source)
  const { data, error } = await supabase.rpc('super_admin_log', since ? { p_source: source, p_since: since } : { p_source: source })
  if (error) throw error
  return data.map((r) => ({ ...r, meta: typeof r.meta === 'object' && r.meta !== null && !Array.isArray(r.meta) ? r.meta : {} }))
}

export type Summary = { newUsers: number; newInstitutions: number; issued: number; revoked: number; txConfirmed: number; txFailed: number; gasUsed: number }
export async function getSummary(since?: string): Promise<Summary> {
  if (DEMO) {
    const certs = demoFixtures.issued(), txs = demoStaff.chainTxs()
    return { newUsers: demoStaff.people().length, newInstitutions: 3, issued: certs.filter((c) => c.issued_at).length, revoked: certs.filter((c) => c.status === 'revoked').length,
      txConfirmed: txs.filter((t) => t.status === 'confirmed').length, txFailed: txs.filter((t) => t.status === 'failed').length, gasUsed: txs.reduce((a, t) => a + (t.gas_used ?? 0), 0) }
  }
  const accountCount = () => {
    const q = supabase.from('profiles').select('id', { count: 'exact', head: true })
    return since ? q.gte('created_at', since) : q
  }
  const institutionCount = () => {
    const q = supabase.from('institutions').select('id', { count: 'exact', head: true }).eq('is_platform', false) // not the platform's own issuer (0021)
    return since ? q.gte('created_at', since) : q
  }
  const certCount = (col: 'issued_at' | 'revoked_at') => {
    let q = supabase.from('certificates').select('id', { count: 'exact', head: true }).not(col, 'is', null)
    if (since) q = q.gte(col, since)
    return col === 'issued_at' ? q.in('status', ISSUED_STATUSES) : q
  }
  const txs = readAll((from, to) => {
    const q = supabase.from('chain_txs').select('status, gas_used', { count: 'exact' })
    return (since ? q.gte('created_at', since) : q).order('created_at').order('id').range(from, to)
  })
  const [newUsers, newInstitutions, issued, revoked, tx] = await Promise.all([
    total(accountCount()), total(institutionCount()), total(certCount('issued_at')), total(certCount('revoked_at')), txs,
  ])
  return {
    newUsers, newInstitutions, issued, revoked,
    txConfirmed: tx.filter((t) => t.status === 'confirmed').length,
    txFailed: tx.filter((t) => t.status === 'failed').length,
    gasUsed: tx.reduce((a, t) => a + (t.gas_used ?? 0), 0),
  }
}

export type ExportCategory = 'audit' | 'logins' | 'chain' | 'certificates' | 'summary' | 'institution_audit' | 'wallet' | SiteLogSource
/** §12.14: record each export in audit_logs (best effort — the file is already in the user's hands). */
export function recordExport(category: ExportCategory, rows: number, range: Range, institution_id?: string): Promise<Result<{ ok: true }>> {
  if (DEMO) return Promise.resolve({ ok: true, data: { ok: true } })
  return callApi('record-export', institution_id ? { category, rows, range, institution_id } : { category, rows, range })
}

export type SystemStatus = {
  network: 'sepolia'; contract_address: string; wallet_address: string; balance_eth: string | null; issues_left: number | null
  block: number | null; chain: { ok: boolean; ms: number }; ipfs: { ok: boolean; ms: number }; checked_at: string
}
export function getSystemStatus(): Promise<Result<SystemStatus>> {
  if (DEMO) return demoStaff.systemStatus()
  return callApi('system-status', {})
}

/** D-043: system wallet money in / out, read from the chain explorer by the API. */
export type WalletEntry = { hash: string; at: string; direction: 'in' | 'out'; counterparty: string; value_eth: string; fee_eth: string; ok: boolean; purpose: string | null }
export type WalletHistory = { address: string; balance_eth: string | null; in_eth: string; out_eth: string; fees_eth: string; entries: WalletEntry[]; source_ok: boolean }
export async function getWalletHistory(since: string | null): Promise<WalletHistory> {
  if (DEMO) return demoStaff.walletHistory()
  const r = await callApi<WalletHistory>('wallet-history', since ? { since } : {})
  if (!r.ok) throw new Error(r.code)
  return r.data
}
