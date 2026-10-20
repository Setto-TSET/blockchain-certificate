import type { Session } from '@supabase/supabase-js'
import type { Membership, MemberRole, Profile, Result, UserRole } from '../features/auth/session'
import type { CertStatus, IssuedCert, IssueInput, IssueResult } from '../services/certificates'
import type { Institution, MyInstitution, RegisterInput } from '../services/institutions'
import type { PortfolioItem, ReceivedCert } from '../services/portfolio'
import type { ProfilePatch } from '../services/profile'
import type { AdminInstitution, ApprovalResult } from '../services/admin'
import type { PublicPortfolio } from '../services/publicPortfolio'
import type { SearchHit } from '../services/search'
import type { VerifyQuery, VerifyResult } from '../services/verify'

/**
 * Demo mode (D-028): browse every screen without the API or database, for previews and screenshots.
 * Two locks: VITE_DEMO_MODE must be "true", and it is always off on a Vercel production build.
 * Everything lives in memory in this tab; nothing reaches Supabase, the API or the chain.
 */
export const DEMO = import.meta.env.VITE_DEMO_MODE === 'true' && import.meta.env.VITE_VERCEL_ENV !== 'production'

export type DemoRole = 'learner' | 'issuer' | 'institution_admin' | 'platform_admin'
export const DEMO_ROLES: { role: DemoRole; label: string; hint: string }[] = [
  { role: 'learner', label: 'นักเรียน/นักศึกษา', hint: 'แฟ้มสะสมผลงาน ใบรับรองที่ได้รับ อัปโหลดผลงาน' },
  { role: 'issuer', label: 'ผู้มีสิทธิ์ออกใบรับรอง', hint: 'ครู/อาจารย์ที่ออกและเพิกถอนใบรับรองได้' },
  { role: 'institution_admin', label: 'ผู้ดูแลสถาบัน', hint: 'ข้อมูลสถาบัน ออกใบรับรอง ใบรับรองที่ออกแล้ว' },
  { role: 'platform_admin', label: 'เจ้าหน้าที่ระบบ', hint: 'หน้าของเจ้าหน้าที่ระบบ' },
]

export const DEMO_INST_ID = '00000000-0000-4000-8000-0000000000d1'
const INST_ID = DEMO_INST_ID
const KEY = 'certchain-demo-role'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
export const subscribeDemo = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const wait = (ms = 500) => new Promise((r) => setTimeout(r, ms))
const ok = <T>(data: T): Result<T> => ({ ok: true, data })

export function demoRole(): DemoRole | null {
  try {
    const v = sessionStorage.getItem(KEY)
    return DEMO_ROLES.some((r) => r.role === v) ? (v as DemoRole) : null
  } catch {
    return null
  }
}
export function setDemoRole(role: DemoRole | null): void {
  try {
    if (role) sessionStorage.setItem(KEY, role)
    else sessionStorage.removeItem(KEY)
  } catch {
    // storage blocked: demo still works for this page view
  }
  emit()
}

// ---- in-memory sample data (realistic Thai, clearly a sample institution; PRODUCT.md "Evidence on Hand") ----
const now = () => new Date().toISOString()
const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()

const institution: Institution = {
  id: INST_ID, name: 'วิทยาลัยเทคโนโลยีตัวอย่าง', address: '99 ถนนพหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400',
  contact_email: 'registrar@example.ac.th', website: 'https://www.example.ac.th', status: 'approved',
}

const profiles: Record<DemoRole, Profile> = {
  learner: profile('learner', 'ธนกร', 'ใจดี', { education_level: 'higher', university: 'วิทยาลัยเทคโนโลยีตัวอย่าง', skills: ['การเขียนโปรแกรม', 'ภาษาอังกฤษ'], share_slug: 'demo0slug1' }),
  issuer: profile('educator', 'สุดารัตน์', 'วงศ์ศรี', { position: 'อาจารย์ประจำสาขาวิทยาการคอมพิวเตอร์' }),
  institution_admin: profile('institution_admin', 'วิภาวดี', 'แสงทอง', {}),
  platform_admin: profile('platform_admin', 'ปกรณ์', 'ศรีสุข', {}),
}
function profile(role: UserRole, first: string, last: string, over: Partial<Profile>): Profile {
  return {
    id: `00000000-0000-4000-8000-00000000000${['learner', 'educator', 'institution_admin', 'platform_admin'].indexOf(role) + 1}`,
    role, email: `${role}@example.ac.th`, first_name: first, last_name: last, avatar_url: null, address: null, bio: null, skills: [],
    university: null, education_level: null, position: null, visibility: 'link_only', share_slug: null, is_active: true,
    two_factor_enabled: false, ...over,
  } as Profile
}

const memberships: Record<DemoRole, Membership[]> = {
  learner: [],
  issuer: [{ institution_id: INST_ID, member_role: 'issuer', institution_name: institution.name }],
  institution_admin: [{ institution_id: INST_ID, member_role: 'owner', institution_name: institution.name }],
  platform_admin: [],
}

let issued: IssuedCert[] = [
  cert('c1', 'ธนกร ใจดี', 'learner@example.ac.th', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'verified', 12),
  cert('c2', 'ณัฐธิดา พรหมมา', 'nattida@example.com', 'อบรมการใช้ปัญญาประดิษฐ์เพื่อการศึกษา', 'unclaimed', 9),
  cert('c3', 'กิตติพงษ์ บุญมี', 'kittipong@example.com', 'การแข่งขันตอบปัญหาวิทยาศาสตร์ ระดับภาค', 'revoked', 30),
  cert('c4', 'ธนกร ใจดี', 'learner@example.ac.th', 'อบรมความปลอดภัยไซเบอร์เบื้องต้น', 'failed', 1),
]
function cert(id: string, name: string, email: string, activity: string, status: CertStatus, ago: number): IssuedCert {
  return { id: `00000000-0000-4000-8000-0000000000${id}`, recipient_name: name, student_email: email, activity_name: activity, status, issued_at: status === 'failed' ? null : days(ago), created_at: days(ago) }
}

let portfolio: PortfolioItem[] = [
  { id: 'p1', title: 'รายงานโครงงานระบบจองห้องประชุม', file_url: 'demo/p1.pdf', mime_type: 'application/pdf', size_bytes: 1_843_200, is_public: true, created_at: days(20) },
  { id: 'p2', title: 'เกียรติบัตรจากภายนอก (สแกน)', file_url: 'demo/p2.jpg', mime_type: 'image/jpeg', size_bytes: 612_000, is_public: false, created_at: days(5) },
]

// Institutions waiting for staff (admin pages)
let adminInstitutions: AdminInstitution[] = [
  { ...institution, created_at: days(60), approved_at: days(58), request: null },
  {
    id: '00000000-0000-4000-8000-0000000000d2', name: 'โรงเรียนมัธยมตัวอย่างวิทยา', address: '12 ถนนมิตรภาพ ตำบลในเมือง อำเภอเมือง จังหวัดขอนแก่น 40000',
    contact_email: 'admin@school.example.ac.th', website: null, status: 'pending', created_at: days(2), approved_at: null,
    request: { id: 'r2', created_at: days(2) },
  },
  {
    id: '00000000-0000-4000-8000-0000000000d3', name: 'ศูนย์ฝึกอบรมทักษะดิจิทัลตัวอย่าง', address: '45 ถนนนิมมานเหมินท์ ตำบลสุเทพ อำเภอเมือง จังหวัดเชียงใหม่ 50200',
    contact_email: 'contact@training.example.com', website: 'https://training.example.com', status: 'pending', created_at: days(1), approved_at: null,
    request: { id: 'r3', created_at: days(1) },
  },
]

// ---- auth ----
export function demoAuth(role: DemoRole | null): { session: Session | null; profile: Profile | null; memberships: Membership[] } {
  if (!role) return { session: null, profile: null, memberships: [] }
  const p = profiles[role]
  // amr "otp" now: guards treat the demo user as having passed the second step.
  const claims = btoa(JSON.stringify({ amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] }))
  const session = { access_token: `demo.${claims}.demo`, user: { id: p.id, email: p.email } } as unknown as Session
  return { session, profile: p, memberships: memberships[role] }
}

// ---- services ----
export const demo = {
  async listMyInstitutions(): Promise<MyInstitution[]> {
    const role = demoRole()
    return role ? memberships[role].map((m) => ({ id: m.institution_id, name: institution.name, status: institution.status, member_role: m.member_role as MemberRole })) : []
  },
  async getInstitution(id: string): Promise<Institution | null> {
    return id === INST_ID ? { ...institution } : null
  },
  async updateInstitutionContact(patch: { contact_email: string; website: string }): Promise<Result> {
    await wait()
    institution.contact_email = patch.contact_email || null
    institution.website = patch.website || null
    return ok(undefined)
  },
  async registerInstitution(_input: RegisterInput): Promise<Result<{ id: string; status: 'pending' }>> {
    await wait()
    return ok({ id: INST_ID, status: 'pending' })
  },
  async listIssued(page: number, size: number): Promise<{ rows: IssuedCert[]; total: number }> {
    const role = demoRole()
    // Issuers see only their own (RLS in the real app); in the demo the issuer "issued" every other one.
    const rows = role === 'issuer' ? issued.filter((_, i) => i % 2 === 0) : issued
    return { rows: rows.slice(page * size, page * size + size), total: rows.length }
  },
  async issueCertificate(input: IssueInput): Promise<Result<IssueResult>> {
    await wait(1500)
    const id = crypto.randomUUID()
    const status: CertStatus = input.student_email.endsWith('@example.ac.th') ? 'verified' : 'unclaimed'
    issued = [{ id, recipient_name: input.recipient_name, student_email: input.student_email, activity_name: input.activity_name, status, issued_at: now(), created_at: now() }, ...issued]
    return ok({ id, cert_uid: '0xdemo', status, tx_hash: '0xdemo', cid: 'demo' })
  },
  async retryCertificate(id: string): Promise<Result<IssueResult>> {
    await wait(1500)
    issued = issued.map((c) => (c.id === id ? { ...c, status: 'verified', issued_at: now() } : c))
    return ok({ id, cert_uid: '0xdemo', status: 'verified', tx_hash: '0xdemo', cid: 'demo' })
  },
  async revokeCertificate(id: string): Promise<Result<{ id: string; status: 'revoked'; tx_hash: string | null }>> {
    await wait(1000)
    issued = issued.map((c) => (c.id === id ? { ...c, status: 'revoked' } : c))
    return ok({ id, status: 'revoked', tx_hash: '0xdemo' })
  },
  async listPortfolio(): Promise<PortfolioItem[]> {
    return demoRole() === 'learner' ? portfolio.map((p) => ({ ...p })) : []
  },
  async listReceived(): Promise<ReceivedCert[]> {
    if (demoRole() !== 'learner') return []
    return issued.filter((c) => c.student_email === 'learner@example.ac.th' && c.status !== 'failed')
      .map((c) => ({ id: c.id, activity_name: c.activity_name, status: c.status, issued_at: c.issued_at, institution_name: institution.name }))
  },
  async uploadPortfolioFile(file: File, title: string): Promise<Result<{ id: string; path: string }>> {
    await wait(800)
    const id = crypto.randomUUID()
    portfolio = [{ id, title, file_url: `demo/${id}`, mime_type: file.type, size_bytes: file.size, is_public: true, created_at: now() }, ...portfolio]
    return ok({ id, path: `demo/${id}` })
  },
  async signedUrl(): Promise<Result<string>> {
    return { ok: false, code: 'demo_no_file' }
  },
  async setItemPublic(id: string, isPublic: boolean): Promise<Result> {
    portfolio = portfolio.map((p) => (p.id === id ? { ...p, is_public: isPublic } : p))
    return ok(undefined)
  },
  async deletePortfolioItem(id: string): Promise<Result> {
    await wait()
    portfolio = portfolio.filter((p) => p.id !== id)
    return ok(undefined)
  },
  async verify(q: VerifyQuery): Promise<Result<VerifyResult>> {
    await wait(900)
    // Demo rule: the sample certificates verify by id; anything else (files, typed codes) is "ไม่พบข้อมูล".
    const c = 'id' in q ? issued.find((x) => x.id === q.id && x.status !== 'failed' && x.status !== 'unclaimed') : undefined
    if (!c) return ok({ status: 'unverified', chain: null, certificate: null })
    return ok({
      status: c.status === 'revoked' ? 'revoked' : 'verified',
      chain: { issuer: '0x5a1F0000000000000000000000000000000Dem0', issued_at: c.issued_at ?? now(), revoked: c.status === 'revoked', ipfs_cid: 'bafy-demo', contract_address: '0xDemo' },
      certificate: {
        id: c.id, cert_uid: '0xdemo', activity_name: c.activity_name, recipient_name: c.recipient_name,
        institution: { name: institution.name, logo_url: null }, issued_by_name: 'สุดารัตน์ วงศ์ศรี',
        issued_at: c.issued_at, expires_at: null, ipfs_cid: 'bafy-demo', tx_hash_issue: '0xdemo', tx_hash_revoke: c.status === 'revoked' ? '0xdemo' : null,
      },
    })
  },
  async publicPortfolio(slug: string): Promise<Result<PublicPortfolio>> {
    await wait(400)
    const p = profiles.learner
    if (slug !== p.share_slug || p.visibility === 'private') return { ok: false, code: 'not_found' }
    return ok({
      profile: { first_name: p.first_name, last_name: p.last_name, role: p.role, bio: p.bio, skills: p.skills ?? [], university: p.university, education_level: p.education_level, position: p.position },
      certificates: issued.filter((c) => c.student_email === 'learner@example.ac.th' && c.status === 'verified')
        .map((c) => ({ id: c.id, activity_name: c.activity_name, institution_name: institution.name, issued_at: c.issued_at, expires_at: null })),
      items: portfolio.filter((i) => i.is_public).map((i) => ({ id: i.id, title: i.title, mime_type: i.mime_type, size_bytes: i.size_bytes, created_at: i.created_at ?? now(), url: '#' })),
    })
  },
  async search(q: string): Promise<SearchHit[]> {
    await wait(300)
    const term = q.trim()
    const p = profiles.learner
    const name = `${p.first_name} ${p.last_name}`
    const hits: SearchHit[] = []
    if (p.visibility === 'public' && p.share_slug && name.includes(term)) hits.push({ kind: 'person', title: name, subtitle: p.university, slug: p.share_slug })
    for (const i of adminInstitutions) if (i.status === 'approved' && i.name.includes(term)) hits.push({ kind: 'institution', title: i.name, institution_id: i.id })
    return hits
  },
  async adminInstitutions(status?: AdminInstitution['status']): Promise<AdminInstitution[]> {
    await wait(300)
    return adminInstitutions.filter((i) => !status || i.status === status).map((i) => ({ ...i }))
  },
  async setInstitutionApproval(id: string, approve: boolean): Promise<Result<ApprovalResult>> {
    await wait(1200)
    const status = approve ? 'approved' : 'suspended'
    adminInstitutions = adminInstitutions.map((i) => (i.id === id ? { ...i, status, approved_at: approve ? now() : i.approved_at, request: null } : i))
    return ok({ id, status, tx_hash: '0xdemo' })
  },
  async updateProfile(patch: ProfilePatch): Promise<Result> {
    await wait()
    const role = demoRole()
    if (role) profiles[role] = { ...profiles[role], ...patch } as Profile
    emit()
    return ok(undefined)
  },
}
