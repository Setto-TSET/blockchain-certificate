import { DEMO } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import { supabase } from '../lib/supabase'
import type { Json } from '../types/database'

export type AuditRow = {
  id: number
  created_at: string | null
  action: string
  actor_id: string | null
  actor_name: string
  target_type: string | null
  target_id: string | null
  /** Human label for the target (activity name, institution name) when the caller may read it. */
  target_label: string
  meta: Json | null
}

type RawAudit = { id: number; created_at: string | null; action: string; actor_id: string | null; target_type: string | null; target_id: string | null; meta: Json | null }
const COLS = 'id, created_at, action, actor_id, target_type, target_id, meta'
const CHUNK = 100

const chunks = <T,>(xs: T[], n = CHUNK): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

/** Display names for actor ids. RLS decides who is readable; anyone else shows as "เจ้าหน้าที่ระบบหรือผู้ใช้อื่น". */
export async function actorNames(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const part of chunks([...new Set(ids)])) {
    const { data, error } = await supabase.from('profiles').select('id, first_name, last_name, email').in('id', part)
    if (error) throw error
    for (const p of data) out.set(p.id, [p.first_name, p.last_name].filter(Boolean).join(' ') || p.email)
  }
  return out
}

async function certLabels(ids: string[], instId?: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const part of chunks([...new Set(ids)])) {
    let q = supabase.from('certificates').select('id, activity_name').in('id', part)
    if (instId) q = q.eq('institution_id', instId)
    const { data, error } = await q
    if (error) throw error
    for (const c of data) out.set(c.id, c.activity_name)
  }
  return out
}

async function decorate(rows: RawAudit[], certs: Map<string, string>, instNames: Map<string, string>): Promise<AuditRow[]> {
  const names = await actorNames(rows.flatMap((r) => (r.actor_id ? [r.actor_id] : [])))
  return rows.map((r) => ({
    ...r,
    actor_name: r.actor_id ? names.get(r.actor_id) ?? 'เจ้าหน้าที่ระบบหรือผู้ใช้อื่น' : 'ระบบ',
    target_label: (r.target_type === 'certificate' && r.target_id ? certs.get(r.target_id) : undefined)
      ?? (r.target_type === 'institution' && r.target_id ? instNames.get(r.target_id) : undefined)
      ?? '—',
  }))
}

/**
 * /institution/:id/audit — rows about this institution (0001 policy) and about its certificates (0010 policy).
 * Certificate rows visible to an admin of several institutions are narrowed to this one by checking each certificate.
 */
export async function listInstitutionAudit(instId: string, sinceIso?: string, limit = 500): Promise<AuditRow[]> {
  if (DEMO) return []
  let qa = supabase.from('audit_logs').select(COLS).eq('target_type', 'institution').eq('target_id', instId).order('created_at', { ascending: false }).limit(limit)
  let qb = supabase.from('audit_logs').select(COLS).eq('target_type', 'certificate').order('created_at', { ascending: false }).limit(limit)
  if (sinceIso) { qa = qa.gte('created_at', sinceIso); qb = qb.gte('created_at', sinceIso) }
  const [a, b, inst] = await Promise.all([qa, qb, supabase.from('institutions').select('id, name').eq('id', instId).maybeSingle()])
  for (const r of [a, b, inst]) if (r.error) throw r.error
  const certs = await certLabels((b.data ?? []).flatMap((r) => (r.target_id ? [r.target_id] : [])), instId)
  const own = (b.data ?? []).filter((r) => r.target_id !== null && certs.has(r.target_id))
  const rows = [...(a.data ?? []), ...own].sort((x, y) => (y.created_at ?? '').localeCompare(x.created_at ?? '')).slice(0, limit)
  return decorate(rows, certs, new Map(inst.data ? [[inst.data.id, inst.data.name]] : []))
}

/** /admin/logs "การกระทำในระบบ" — staff read every row (0001 "staff read"). */
export async function listAllAudit(sinceIso?: string, limit = 1000): Promise<AuditRow[]> {
  if (DEMO) return demoStaff.audit()
  let q = supabase.from('audit_logs').select(COLS).order('created_at', { ascending: false }).limit(limit)
  if (sinceIso) q = q.gte('created_at', sinceIso)
  const { data, error } = await q
  if (error) throw error
  const certIds = data.flatMap((r) => (r.target_type === 'certificate' && r.target_id ? [r.target_id] : []))
  const instIds = [...new Set(data.flatMap((r) => (r.target_type === 'institution' && r.target_id ? [r.target_id] : [])))]
  const instNames = new Map<string, string>()
  for (const part of chunks(instIds)) {
    const { data: insts, error: e } = await supabase.from('institutions').select('id, name').in('id', part)
    if (e) throw e
    for (const i of insts) instNames.set(i.id, i.name)
  }
  return decorate(data, await certLabels(certIds), instNames)
}
