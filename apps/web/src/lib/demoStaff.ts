import type { Result } from '../features/auth/session'
import type { AdminUser, ReviewItem, ReviewOutcome, UserFilter, UserPage } from '../services/admin'
import type { AuditRow } from '../services/audit'
import type { LibraryFile } from '../services/files'
import type { CertLogRow, LoginRow, SiteLogRow, SystemStatus, TxRow, WalletHistory } from '../services/logs'
import { DEMO_ORIGINAL_URL, demo, demoFixtures, demoRole } from './demo'
import { memberStatus } from './memberStatus'

// Sample data of the staff pages in demo mode (D-028). In memory like lib/demo.ts, which holds the institutions.
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
const ok = <T>(data: T): Result<T> => ({ ok: true, data })
const no = (code: string): { ok: false; code: string } => ({ ok: false, code })
const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString()
const days = (n: number) => hours(n * 24)
const uid = (group: number, n: number) => `00000000-0000-4000-8000-${String(group).padStart(4, '0')}${String(n).padStart(8, '0')}`

const FIRST = ['กานต์', 'ขวัญใจ', 'จิราพร', 'ชยพล', 'ณิชา', 'ธนภัทร', 'นภัส', 'ปิยะ', 'พิมพ์ชนก', 'ภาณุ', 'มนัส', 'ศิริวรรณ']
const LAST = ['แก้วมณี', 'จันทร์เพ็ญ', 'ชูศรี', 'ทองสุข', 'บุญเรือง']
const SCHOOLS = ['วิทยาลัยเทคโนโลยีตัวอย่าง', 'โรงเรียนมัธยมตัวอย่างวิทยา', null]

let people: AdminUser[] = [
  ...demoFixtures.people().map(({ profile: p, joined_at }): AdminUser => ({
    id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: hours(1),
    avatar_url: null, university: p.university, verified_at: joined_at, verified_by_label: 'เจ้าหน้าที่ระบบ ปกรณ์ ศรีสุข',
  })),
  ...Array.from({ length: 60 }, (_, i): AdminUser => {
    const waiting = i % 12 === 5, rejected = i === 8, suspended = i === 14
    return {
      id: uid(1, i + 1), name: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}`, email: `member${i + 1}@example.com`, role: i % 9 === 4 ? 'educator' : 'learner',
      is_active: !suspended, created_at: days(i * 1.5), last_seen_at: i % 7 === 3 ? null : hours(i * 5 + 2), avatar_url: null, university: SCHOOLS[i % SCHOOLS.length]!,
      verified_at: waiting || rejected ? null : days(i), verification_rejected_at: rejected ? days(1) : null, verified_by_label: waiting || rejected ? null : 'เจ้าหน้าที่ระบบ ปกรณ์ ศรีสุข',
    }
  }),
]
const change = (id: string, over: Partial<AdminUser>) => { people = people.map((u) => (u.id === id ? { ...u, ...over } : u)) }

const SCAN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 850"><path fill="ivory" d="M0 0h1200v850H0z"/><g fill="none" stroke="teal" stroke-width="10"><path d="M50 50h1100v750H50z"/><path d="M350 260h500M250 400h700M400 500h400M700 650h250"/></g><circle cx="280" cy="640" r="65" fill="teal"/></svg>')}`
const DOCS: [title: string, owner: string, daysAgo: number, mime: string, url: string | null][] = [
  ['เกียรติบัตรอบรมปฐมพยาบาล', 'กานต์ แก้วมณี', 9, 'application/pdf', DEMO_ORIGINAL_URL],
  ['ผลสอบ TOEIC', 'ณิชา บุญเรือง', 6, 'image/png', SCAN],
  ['ใบรับรองการฝึกงาน', 'ธนภัทร แก้วมณี', 4, 'application/pdf', null],
  ['รางวัลชนะเลิศแข่งขันหุ่นยนต์', 'ปิยะ ทองสุข', 3, 'image/png', SCAN],
  ['เกียรติบัตรวิทยากร', 'ปกรณ์ ศรีสุข', 1, 'application/pdf', DEMO_ORIGINAL_URL], // the sample staff member's own file
  ['ค่ายภาษาอังกฤษฤดูร้อน', 'นภัส จันทร์เพ็ญ', 0, 'image/png', SCAN],
]
const idOf = (name: string) => people.find((u) => u.name === name)?.id ?? uid(9, 9)
let docs: ReviewItem[] = DOCS.map(([title, owner_name, ago, mime_type, url], i) => ({
  id: uid(2, i + 1), title, owner_name, owner_id: idOf(owner_name), owner_avatar: null, mime_type, url, size_bytes: 240_000 + i * 310_000, created_at: days(ago),
}))
/** This one passes but does not reach the blockchain on the first try, so that step can be seen. */
const FAILS_FIRST = uid(2, 4)
const anchored = (id: string): ReviewOutcome =>
  ({ id, review_status: 'verified', anchor: { certificate_id: uid(3, 1), status: 'verified', tx_hash: '0xdemo', cid: 'demo', doc_hash: '0f892808f16688ea8e98e5b0ff80042a' } })

const file = (n: number, over: Partial<LibraryFile>): LibraryFile => ({
  id: uid(4, n), source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 180_000 + n * 97_000, owner: 'กานต์ แก้วมณี', institution: null,
  cert_status: null, created_at: days(n), deleted_at: null, purge_at: null, deletable: true, ...over,
})
let files: LibraryFile[] = [
  file(1, { name: 'ผลสอบ TOEIC', kind: 'image', mime: 'image/png', owner: 'ณิชา บุญเรือง' }),
  ...demoFixtures.issued().filter((c) => c.issued_at).map((c, i) => file(i + 2, {
    source: 'ipfs', name: c.activity_name, owner: c.recipient_name || (c.student_email ?? '—'), institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง', cert_status: c.status, deletable: c.status === 'revoked', created_at: c.issued_at,
  })),
  ...Array.from({ length: 18 }, (_, i) => file(i + 30, { name: `ผลงานชิ้นที่ ${i + 1}`, kind: i % 5 === 4 ? 'other' : i % 2 ? 'image' : 'pdf', mime: null, owner: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}` })),
  file(60, { name: 'ภาพกิจกรรมเก่า', kind: 'image', mime: 'image/png', deleted_at: days(4), purge_at: days(-26) }),
  file(61, { name: 'สำเนาเกียรติบัตรซ้ำ', deleted_at: days(12), purge_at: days(-18) }),
]

const SITE: [source: string, who: string | null, action: string, target: string | null, status: string | null, meta: Record<string, unknown>][] = [
  ['login', 'member4@example.com', 'login', null, 'failed', { ip: '203.0.113.7', device: 'Chrome' }],
  ['audit', 'ปกรณ์ ศรีสุข', 'file.verify', 'ผลสอบ TOEIC', null, {}],
  ['chain', null, 'issue', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'confirmed', { tx_hash: '0xdemo' }],
  ['share', 'ธนกร ใจดี', 'share.create', null, 'active', { views: 3, expires_at: null }],
  ['verify', null, 'verify.code', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'verified', { institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง' }],
  ['upload', 'นภัส จันทร์เพ็ญ', 'upload', 'ค่ายภาษาอังกฤษฤดูร้อน', 'pending', { mime: 'image/png', bytes: 412_000 }],
  ['request', 'โรงเรียนมัธยมตัวอย่างวิทยา', 'request', null, 'pending', {}],
]
const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

export const demoStaff = {
  async users({ search, role, status, page }: UserFilter): Promise<UserPage> {
    await wait()
    const words = search.toLowerCase().split(/\s+/).filter(Boolean)
    const rows = people.filter((u) => (!role || u.role === role) && (!status || memberStatus(u) === status) && words.every((w) => `${u.name} ${u.email}`.toLowerCase().includes(w)))
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    const at = Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1))
    return { rows: rows.slice(at * 25, at * 25 + 25), total: rows.length, page: at }
  },
  async user(id: string): Promise<AdminUser | null> { await wait(); return people.find((u) => u.id === id) ?? null },
  async staff(): Promise<AdminUser[]> { await wait(); return people.filter((u) => u.role === 'super_admin' || u.role === 'platform_admin').sort((a, b) => b.role.localeCompare(a.role)) },
  async verifyQueue(): Promise<AdminUser[]> { await wait(); return people.filter((u) => memberStatus(u) === 'pending').sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '')) },
  async stillWaiting(kind: 'inst' | 'member', id: string): Promise<boolean> {
    if (kind === 'inst') return (await demo.adminInstitutions('pending')).some((i) => i.id === id)
    return people.some((u) => u.id === id && !u.verified_at && !u.verification_rejected_at) // as services/admin.ts: also a suspended one
  },
  async manageUser(input: { action: 'delete'; user_id: string } | { action: 'verify'; user_id: string; approve: boolean }): Promise<Result<{ user_id: string }>> {
    await wait(700)
    if (input.action === 'delete') people = people.filter((u) => u.id !== input.user_id)
    else change(input.user_id, input.approve ? { verified_at: days(0), verified_by_label: 'เจ้าหน้าที่ระบบ' } : { verification_rejected_at: days(0) })
    return ok({ user_id: input.user_id })
  },
  async setSuspended(user_id: string, suspend: boolean): Promise<Result<{ user_id: string; is_active: boolean }>> {
    await wait(700)
    change(user_id, { is_active: !suspend })
    return ok({ user_id, is_active: !suspend })
  },
  async managePlatformAdmin(action: 'add' | 'remove', email: string): Promise<Result<{ user_id: string; role: AdminUser['role']; invited: boolean }>> {
    await wait(700)
    const role = action === 'add' ? 'platform_admin' : 'learner'
    const found = people.find((u) => u.email.toLowerCase() === email.toLowerCase())
    if (found) { change(found.id, { role }); return ok({ user_id: found.id, role, invited: false }) }
    if (action === 'remove') return no('not_found')
    const id = uid(5, people.length)
    people = [...people, { id, name: email, email, role, is_active: true, created_at: days(0), last_seen_at: null }]
    return ok({ user_id: id, role, invited: true })
  },
  async reviewQueue(): Promise<ReviewItem[]> { await wait(); return docs.map((d) => ({ ...d })) },
  async reviewFile(id: string, approve: boolean): Promise<Result<ReviewOutcome>> {
    await wait(approve ? 1500 : 500)
    const doc = docs.find((d) => d.id === id)
    if (!doc) return no('already_reviewed')
    if (demoRole() === 'platform_admin' && doc.owner_name === 'ปกรณ์ ศรีสุข') return no('review_own_file')
    docs = docs.filter((d) => d.id !== id)
    if (!approve) return ok({ id, review_status: 'rejected' })
    return ok(id === FAILS_FIRST ? { id, review_status: 'verified', anchor_error: 'anchor_failed' } : anchored(id))
  },
  async anchorFile(id: string): Promise<Result<ReviewOutcome>> { await wait(1200); return ok(anchored(id)) },

  async library(view: 'active' | 'trash'): Promise<LibraryFile[]> {
    await wait()
    return files.filter((f) => (f.deleted_at !== null) === (view === 'trash')).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  },
  async manageFile(id: string, action: 'delete' | 'restore' | 'open'): Promise<Result<{ id: string; action: string; url?: string }>> {
    await wait(500)
    if (action === 'open') return ok({ id, action, url: DEMO_ORIGINAL_URL })
    files = files.map((f) => (f.id === id ? { ...f, deleted_at: action === 'delete' ? days(0) : null, purge_at: action === 'delete' ? days(-30) : null } : f))
    return ok({ id, action })
  },

  siteLog: (source: string): SiteLogRow[] => times(132, (i) => ({ i, row: SITE[i % SITE.length]! })).filter(({ row }) => source === 'all' || row[0] === source)
    .map(({ i, row: [from, who, action, target, status, meta] }) => ({ id: `s${i}`, at: hours(i), source: from, who, action, target, status, meta })),
  audit: (): AuditRow[] => times(64, (i) => ({ id: i + 1, created_at: hours(i * 3), action: i % 3 ? 'file.verify' : 'institution.approve', actor_id: null, actor_name: 'ปกรณ์ ศรีสุข', target_type: null, target_id: null, target_label: i % 3 ? 'ผลสอบ TOEIC' : 'วิทยาลัยเทคโนโลยีตัวอย่าง', meta: null })),
  logins: (): LoginRow[] => times(40, (i) => ({ id: i + 1, created_at: hours(i * 2), email: `member${(i % 9) + 1}@example.com`, success: i % 6 !== 5, ip: '203.0.113.7', user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0' })),
  chainTxs: (): TxRow[] => times(12, (i) => ({ id: `t${i}`, created_at: days(i), kind: i % 4 === 3 ? 'revoke' : 'issue', tx_hash: `0x${String(i).padStart(64, 'a')}`, status: i === 5 ? 'failed' : 'confirmed', gas_used: 148_000 + i * 900, attempts: 1, confirmed_at: days(i) })),
  certLog: (): CertLogRow[] => demoFixtures.issued().map((c) => ({ id: c.id, created_at: c.created_at, institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง', issuer: 'สุดารัตน์ วงศ์ศรี', activity_name: c.activity_name, status: c.status })),
  /** Fewer than 20 certificates left, so the low-gas warning can be seen. */
  async systemStatus(): Promise<Result<SystemStatus>> {
    await wait(700)
    return ok({ network: 'sepolia', contract_address: `0x${'c0de'.repeat(10)}`, wallet_address: `0x${'ab12'.repeat(10)}`, balance_eth: '0.0041', issues_left: 14, block: 9_412_077, chain: { ok: true, ms: 212 }, ipfs: { ok: true, ms: 640 }, checked_at: new Date().toISOString() })
  },
  async walletHistory(): Promise<WalletHistory> {
    await wait()
    return {
      address: `0x${'ab12'.repeat(10)}`, balance_eth: '0.0041', in_eth: '0.05', out_eth: '0.0459', fees_eth: '0.0459', source_ok: true,
      entries: times(8, (i) => ({ hash: `0x${String(i).padStart(64, 'b')}`, at: days(i), direction: i === 7 ? 'in' : 'out', counterparty: `0x${'c0de'.repeat(10)}`, value_eth: i === 7 ? '0.05' : '0', fee_eth: i === 7 ? '0' : '0.0021', ok: i !== 2, purpose: i === 7 ? 'deposit' : 'issue' })),
    }
  },
  people: () => people,
}
