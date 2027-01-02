import type { Session } from '@supabase/supabase-js'
import { ISSUED_STATUSES } from './labels'
import type { Membership, MemberRole, Profile, Result, UserRole } from '../features/auth/session'
import type { CertStatus, IssuedCert, IssueInput, IssueResult } from '../services/certificates'
import type { Institution, MyInstitution, RegisterInput, TemplateDefaults } from '../services/institutions'
import type { PortfolioItem, ReceivedCert } from '../services/portfolio'
import type { AppNotification } from '../services/notifications'
import type { ProfilePatch } from '../services/profile'
import type { AdminInstitution, ApprovalResult } from '../services/admin'
import type { PublicPortfolio } from '../services/publicPortfolio'
import type { PublicInstitution, PublicPerson } from '../services/public'
import type { VerifyBatchResult, VerifyQuery, VerifyResult } from '../services/verify'

/**
 * Demo mode (D-028): browse every screen without the API or database, for previews and screenshots.
 * Two locks: VITE_DEMO_MODE must be "true", and it is always off on a Vercel production build.
 * Everything lives in memory in this tab; nothing reaches Supabase, the API or the chain.
 */
export const DEMO = import.meta.env.VITE_DEMO_MODE === 'true' && import.meta.env.VITE_VERCEL_ENV !== 'production'

export type DemoRole = 'learner' | 'issuer' | 'institution_admin' | 'platform_admin' | 'super_admin'
export const DEMO_ROLES: { role: DemoRole; label: string; hint: string }[] = [
  { role: 'learner', label: 'ผู้ใช้ทั่วไป/นักเรียน', hint: 'แฟ้มสะสมผลงาน เกียรติบัตรที่ได้รับ อัปโหลดผลงาน' },
  { role: 'issuer', label: 'ผู้มีสิทธิ์ออกเกียรติบัตร', hint: 'ครู/อาจารย์ที่ออกและเพิกถอนเกียรติบัตรได้' },
  { role: 'institution_admin', label: 'ผู้ดูแลสถาบัน', hint: 'ข้อมูลสถาบัน ออกเกียรติบัตร เกียรติบัตรที่ออกแล้ว' },
  { role: 'platform_admin', label: 'เจ้าหน้าที่ระบบ', hint: 'หน้าของเจ้าหน้าที่ระบบ' },
  { role: 'super_admin', label: 'ผู้ดูแลระบบสูงสุด', hint: 'ทุกหน้า รวมค่าแก๊สและประวัติทุกหมวด' },
]

export const DEMO_INST_ID = '00000000-0000-4000-8000-0000000000d1'
const INST_ID = DEMO_INST_ID
// The demo original (public/demo/certificate.pdf, made with apps/api scripts/render-sample.ts) of certificate c1,
// so /verify can compare modified copies without IPFS (D-035). Other demo certificates have no original file.
export const DEMO_CID = 'demo'
export const DEMO_ORIGINAL_URL = '/demo/certificate.pdf'
const DEMO_DOC_HASH = '1c3cb53600622577c200dbdec80cd05a7b8c582c6e1c71baa9e564d9daf9d277'
const DEMO_ORIGINAL_ID = '00000000-0000-4000-8000-0000000000c1'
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
  contact_email: 'registrar@example.ac.th', website: 'https://www.example.ac.th', status: 'approved', approved_at: '2026-10-01T00:00:00Z',
}

const profiles: Record<DemoRole, Profile> = {
  learner: profile('learner', 'ธนกร', 'ใจดี', { education_level: 'higher', university: 'วิทยาลัยเทคโนโลยีตัวอย่าง', skills: ['การเขียนโปรแกรม', 'ภาษาอังกฤษ'], share_slug: 'demo0slug1' }),
  issuer: profile('educator', 'สุดารัตน์', 'วงศ์ศรี', { position: 'อาจารย์ประจำสาขาวิทยาการคอมพิวเตอร์' }),
  institution_admin: profile('institution_admin', 'วิภาวดี', 'แสงทอง', {}),
  platform_admin: profile('platform_admin', 'ปกรณ์', 'ศรีสุข', {}),
  super_admin: profile('super_admin', 'อรทัย', 'มั่นคง', {}),
}
function profile(role: UserRole, first: string, last: string, over: Partial<Profile>): Profile {
  return {
    id: `00000000-0000-4000-8000-00000000000${['learner', 'educator', 'institution_admin', 'platform_admin', 'super_admin'].indexOf(role) + 1}`,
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
  super_admin: [],
}

let issued: IssuedCert[] = [
  cert('c1', 'ธนกร ใจดี', 'learner@example.ac.th', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'verified', 12),
  cert('c2', 'ณัฐธิดา พรหมมา', 'nattida@example.com', 'อบรมการใช้ปัญญาประดิษฐ์เพื่อการศึกษา', 'unclaimed', 9),
  cert('c3', 'กิตติพงษ์ บุญมี', 'kittipong@example.com', 'การแข่งขันตอบปัญหาวิทยาศาสตร์ ระดับภาค', 'revoked', 30),
  cert('c4', 'ธนกร ใจดี', 'learner@example.ac.th', 'อบรมความปลอดภัยไซเบอร์เบื้องต้น', 'failed', 1),
  ...['ปวีณา สุขสม', 'ภูมิพัฒน์ แก้วใส', 'ศิริพร ทองดี', 'อนุชา พึ่งธรรม', 'กมลชนก วงษ์ทอง', 'ธีรภัทร จันทร์เพ็ญ'].map((name, i) =>
    cert(`d${i + 1}`, name, `student${i + 1}@example.com`, 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', i === 4 ? 'unclaimed' : 'verified', 12)),
]
function cert(id: string, name: string, email: string, activity: string, status: CertStatus, ago: number): IssuedCert {
  return { id: `00000000-0000-4000-8000-0000000000${id}`, recipient_name: name, student_email: email, activity_name: activity, status, issued_at: status === 'failed' ? null : days(ago), created_at: days(ago),
    ...(status === 'revoked' ? { revoked_at: days(ago - 5), revoke_reason: 'ข้อมูลผู้รับไม่ถูกต้อง' } : {}) }
}

const note = (id: string, title: string, body: string, link: string, ago: number, is_read = false): AppNotification => ({ id, title, body, link, is_read, created_at: days(ago) })
const notifications: Record<DemoRole, AppNotification[]> = {
  learner: [
    note('n1', 'ได้รับเกียรติบัตรใหม่', `${institution.name}: ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5`, '/me/documents', 12),
    note('n2', 'คำขอเข้าร่วมสถาบันได้รับอนุมัติ', institution.name, '/me/institutions', 20, true),
  ],
  issuer: [],
  institution_admin: [note('n3', 'มีคำขอเข้าร่วมสถาบันใหม่', institution.name, `/institution/${INST_ID}/requests`, 1)],
  platform_admin: [note('n4', 'คำขออนุมัติสถาบันใหม่', 'ศูนย์ฝึกอบรมทักษะดิจิทัลตัวอย่าง', '/admin/requests', 1), note('n5', 'คำขออนุมัติสถาบันใหม่', 'โรงเรียนมัธยมตัวอย่างวิทยา', '/admin/requests', 2)],
  super_admin: [],
}

let portfolio: PortfolioItem[] = [
  { id: 'p1', title: 'รายงานโครงงานระบบจองห้องประชุม', file_url: 'demo/p1.pdf', mime_type: 'application/pdf', size_bytes: 1_843_200, is_public: true, created_at: days(20) },
  { id: 'p2', title: 'เกียรติบัตรจากหน่วยงานภายนอก (สแกน)', file_url: 'demo/p2.jpg', mime_type: 'image/jpeg', size_bytes: 612_000, is_public: false, created_at: days(5) },
]

// Institutions waiting for staff (admin pages)
let adminInstitutions: AdminInstitution[] = [
  { ...institution, created_at: days(60), approved_at: days(58), request: null, wallet_address: '0xdemo' },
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
  {
    id: '00000000-0000-4000-8000-0000000000d6', name: 'วิทยาลัยการอาชีพตัวอย่าง', address: '7 ถนนเพชรเกษม ตำบลหาดใหญ่ อำเภอหาดใหญ่ จังหวัดสงขลา 90110',
    contact_email: 'info@college.example.ac.th', website: 'https://college.example.ac.th', status: 'approved', created_at: days(33), approved_at: days(31), request: null, wallet_address: null,
  },
  {
    id: '00000000-0000-4000-8000-0000000000d7', name: 'ศูนย์ภาษาตัวอย่าง', address: '101 ถนนสีลม แขวงสีลม เขตบางรัก กรุงเทพฯ 10500',
    contact_email: 'hello@language.example.com', website: 'https://language.example.com', status: 'suspended', created_at: days(90), approved_at: days(88), request: null, wallet_address: '0xdemo',
  },
  {
    id: '00000000-0000-4000-8000-0000000000d8', name: 'ชมรมถ่ายภาพตัวอย่าง', address: '3 ถนนราชดำเนิน ตำบลในเมือง อำเภอเมือง จังหวัดนครราชสีมา 30000',
    contact_email: 'club@photo.example.com', website: null, status: 'suspended', created_at: days(20), approved_at: null, request: null,
  },
]

// ---- public directory (home page, /search, /org/:id; ported from PR #15) ----
const publicInstitutions: PublicInstitution[] = [
  { id: INST_ID, name: institution.name, address: institution.address, contact_email: institution.contact_email, website: institution.website, logo_url: null, approved_at: days(40) },
  { id: '00000000-0000-4000-8000-0000000000d4', name: 'โรงเรียนมัธยมสาธิตตัวอย่าง', address: '12 ถนนนิมมานเหมินท์ ตำบลสุเทพ อำเภอเมือง เชียงใหม่ 50200', contact_email: 'academic@example.ac.th', website: null, logo_url: null, approved_at: days(25) },
  { id: '00000000-0000-4000-8000-0000000000d5', name: 'สถาบันฝึกอบรมดิจิทัลตัวอย่าง', address: '88 ถนนมิตรภาพ ตำบลในเมือง อำเภอเมือง ขอนแก่น 40000', contact_email: null, website: 'https://training.example.org', logo_url: null, approved_at: days(8) },
]
const publicPeople: { person: PublicPerson; portfolio: PublicPortfolio }[] = [
  person('demo0slug2', 'ณัฐธิดา', 'พรหมมา', 'secondary', 'โรงเรียนมัธยมสาธิตตัวอย่าง', null, ['วิทยาศาสตร์', 'การนำเสนอ'],
    [['การแข่งขันตอบปัญหาวิทยาศาสตร์ ระดับภาค', 1, 30], ['ค่ายเยาวชนนักประดิษฐ์', 1, 64]], ['โครงงานเครื่องกรองน้ำจากวัสดุธรรมชาติ']),
  person('demo0slug3', 'สุดารัตน์', 'วงศ์ศรี', null, null, 'อาจารย์ประจำสาขาวิทยาการคอมพิวเตอร์', ['ปัญญาประดิษฐ์'],
    [['อบรมการใช้ปัญญาประดิษฐ์เพื่อการศึกษา', 2, 9]], []),
]
function person(slug: string, first: string, last: string, level: PublicPerson['education_level'], school: string | null, position: string | null,
  skills: string[], certs: [string, number, number][], works: string[]): { person: PublicPerson; portfolio: PublicPortfolio } {
  const certificates = certs.map(([activity_name, inst, ago], i) => ({
    id: `00000000-0000-4000-8000-00000000${slug.slice(-1)}0${i}0`, activity_name, institution_name: publicInstitutions[inst]!.name, issued_at: days(ago), expires_at: null,
  }))
  return {
    person: { slug, first_name: first, last_name: last, education_level: level, university: school, position, cert_count: certificates.length },
    portfolio: {
      profile: { first_name: first, last_name: last, role: position ? 'educator' : 'learner', bio: null, skills, university: school, education_level: level, position, verified: level !== null,
        email: position ? 'sudarat.w@example.ac.th' : null },
      certificates,
      items: works.map((title, i) => ({ id: `w${slug}${i}`, title, mime_type: 'application/pdf', size_bytes: 480_000, created_at: days(15 + i), url: '#' })),
    },
  }
}
const has = (text: string, q: string) => text.toLowerCase().includes(q.trim().toLowerCase())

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
    return role ? memberships[role].map((m) => ({ id: m.institution_id, name: institution.name, status: institution.status, approved_at: institution.approved_at, member_role: m.member_role as MemberRole })) : []
  },
  async getInstitution(id: string): Promise<Institution | null> {
    return id === INST_ID ? { ...institution } : null
  },
  async updateInstitutionContact(patch: { contact_email: string; website: string; description: string; facebook_url: string }): Promise<Result> {
    await wait()
    institution.contact_email = patch.contact_email || null
    institution.website = patch.website || null
    institution.description = patch.description || null
    institution.facebook_url = patch.facebook_url || null
    return ok(undefined)
  },
  async saveTemplateDefaults(d: TemplateDefaults): Promise<Result<TemplateDefaults & { signature_removed: boolean }>> {
    await wait()
    const signature_removed = !!institution.default_signature_path && institution.default_signer_name !== d.default_signer_name
    Object.assign(institution, d, signature_removed ? { default_signature_path: null } : {})
    return ok({ ...d, signature_removed })
  },
  async saveSignature(instId: string): Promise<Result<{ signature_path: string }>> {
    await wait()
    if (!institution.default_signer_name) return { ok: false, code: 'signer_required' }
    institution.default_signature_path = `${instId}/00000000-0000-4000-8000-0000000000e1.png`
    return ok({ signature_path: institution.default_signature_path })
  },
  async removeSignature(): Promise<Result<{ signature_path: null }>> {
    await wait()
    institution.default_signature_path = null
    return ok({ signature_path: null })
  },
  async registerInstitution(_input: RegisterInput): Promise<Result<{ id: string; status: 'pending' }>> {
    await wait()
    return ok({ id: INST_ID, status: 'pending' })
  },
  /** Issuers see only their own (RLS in the real app); in the demo the issuer "issued" every other one. */
  async listAllIssued(): Promise<IssuedCert[]> {
    return issued.filter((_, i) => demoRole() !== 'issuer' || i % 2 === 0).map((c) => ({ ...c }))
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
    issued = issued.map((c) => (c.id === id ? { ...c, status: 'revoked', revoked_at: now() } : c))
    return ok({ id, status: 'revoked', tx_hash: '0xdemo' })
  },
  async listNotifications(): Promise<AppNotification[]> {
    const role = demoRole()
    return role ? notifications[role].map((n) => ({ ...n })) : []
  },
  async markRead(id?: string): Promise<Result> {
    const role = demoRole()
    if (role) notifications[role] = notifications[role].map((n) => (!id || n.id === id ? { ...n, is_read: true } : n))
    return ok(undefined)
  },
  async listPortfolio(): Promise<PortfolioItem[]> {
    return demoRole() === 'learner' ? portfolio.map((p) => ({ ...p })) : []
  },
  async listReceived(): Promise<ReceivedCert[]> {
    if (demoRole() !== 'learner') return []
    return issued.filter((c) => c.student_email === 'learner@example.ac.th' && c.status !== 'failed')
      .map((c) => ({ id: c.id, activity_name: c.activity_name, status: c.status, issued_at: c.issued_at, institution_name: institution.name, created_at: c.created_at, revoked_at: c.revoked_at, revoke_reason: c.revoke_reason }))
  },
  async uploadPortfolioFile(file: File, title: string, onProgress?: (pct: number) => void): Promise<Result<{ id: string; path: string }>> {
    for (const pct of [12, 30, 55, 78, 100]) { await wait(160); onProgress?.(pct) }
    await wait(300)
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
      chain: { issued_at: c.issued_at ?? now(), revoked: c.status === 'revoked', doc_hash: c.id === DEMO_ORIGINAL_ID ? DEMO_DOC_HASH : '0'.repeat(64) },
      certificate: {
        activity_name: c.activity_name, recipient_name: c.recipient_name,
        institution: { name: institution.name, logo_url: null }, issued_by_name: 'สุดารัตน์ วงศ์ศรี',
        issued_at: c.issued_at, expires_at: null, ipfs_cid: c.id === DEMO_ORIGINAL_ID ? DEMO_CID : null,
      },
    })
  },
  async verifyBatch(b: { doc_hashes: string[]; ids: string[] }): Promise<Result<VerifyBatchResult>> {
    const one = async (q: VerifyQuery) => {
      const r = await this.verify(q)
      return r.ok ? r.data : ({ status: 'unverified', chain: null, certificate: null } as const)
    }
    // No real file has its hash on the demo chain, except the demo original itself.
    const hashes = await Promise.all(b.doc_hashes.map((h) => (h === DEMO_DOC_HASH ? one({ id: DEMO_ORIGINAL_ID }) : one({ cert_uid: h }))))
    return ok({ hashes, ids: await Promise.all(b.ids.map((id) => one({ id }))) })
  },
  async publicPortfolio(slug: string): Promise<Result<PublicPortfolio>> {
    await wait(400)
    const p = profiles.learner
    const sample = publicPeople.find((x) => x.person.slug === slug && slug !== p.share_slug)
    if (sample) return ok(sample.portfolio)
    if (slug !== p.share_slug || p.visibility === 'private') return { ok: false, code: 'not_found' }
    return ok({
      profile: { first_name: p.first_name, last_name: p.last_name, role: p.role, bio: p.bio, skills: p.skills ?? [], university: p.university, education_level: p.education_level, position: p.position },
      certificates: issued.filter((c) => c.student_email === 'learner@example.ac.th' && c.status === 'verified')
        .map((c) => ({ id: c.id, activity_name: c.activity_name, institution_name: institution.name, issued_at: c.issued_at, expires_at: null })),
      items: portfolio.filter((i) => i.is_public).map((i) => ({ id: i.id, title: i.title, mime_type: i.mime_type, size_bytes: i.size_bytes, created_at: i.created_at ?? now(), url: '#' })),
    })
  },
  async listPublicInstitutions(query: string): Promise<PublicInstitution[]> {
    await wait(300)
    return publicInstitutions.filter((i) => has(i.name, query))
  },
  async getPublicInstitution(id: string): Promise<PublicInstitution | null> {
    return publicInstitutions.find((i) => i.id === id) ?? null
  },
  async searchPeople(query: string): Promise<PublicPerson[]> {
    await wait(300)
    return publicPeople.map((p) => p.person).filter((p) => has([p.first_name, p.last_name, p.university].join(' '), query))
  },
  async adminInstitutions(status?: AdminInstitution['status']): Promise<AdminInstitution[]> {
    await wait(300)
    return adminInstitutions.filter((i) => !status || i.status === status).map((i) => ({ ...i }))
  },
  async setInstitutionApproval(id: string, approve: boolean): Promise<Result<ApprovalResult>> {
    await wait(1200)
    const status = approve ? 'approved' : 'suspended'
    adminInstitutions = adminInstitutions.map((i) => (i.id === id ? { ...i, status, approved_at: approve ? now() : i.approved_at, request: null, wallet_address: approve ? '0xdemo' : i.wallet_address } : i))
    return ok({ id, status, tx_hash: '0xdemo' })
  },
  async institutionCounts(id: string): Promise<{ certificates: number; members: number }> {
    await wait(300)
    return id === INST_ID ? { certificates: issued.filter((c) => ISSUED_STATUSES.includes(c.status)).length, members: Object.values(memberships).filter((m) => m.length > 0).length } : { certificates: 0, members: 0 }
  },
  async addShareSlug(slug: string): Promise<Result> {
    await wait()
    const role = demoRole()
    if (role && !profiles[role].share_slug) profiles[role] = { ...profiles[role], share_slug: slug }
    emit()
    return ok(undefined)
  },
  async updateProfile(patch: ProfilePatch): Promise<Result> {
    await wait()
    const role = demoRole()
    if (role) profiles[role] = { ...profiles[role], ...patch } as Profile
    emit()
    return ok(undefined)
  },
}

/** One set of sample facts for every demo screen (dashboards, members, users) so numbers never contradict each other. */
export const demoFixtures = {
  institution: () => ({ ...institution }),
  issued: (): IssuedCert[] => issued.map((c) => ({ ...c })),
  people: (): { key: DemoRole; profile: Profile; membership: Membership | null; joined_at: string }[] =>
    (Object.keys(profiles) as DemoRole[]).map((key, i) => ({ key, profile: profiles[key], membership: memberships[key][0] ?? null, joined_at: days(120 - i * 25) })),
}
