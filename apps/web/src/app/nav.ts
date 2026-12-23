import type { MemberRole, UserRole } from '../features/auth/session'

/** href: a link out of the zone (no route of its own), e.g. หน้าหลัก = the public home page (D-074). */
export type NavItem = { path: string; label: string; href?: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[]; extra?: boolean; tabs?: Record<string, string> }

const INST_ADMINS: MemberRole[] = ['owner', 'admin']
export const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']

// Main menus follow the thesis book (บทที่ 2, รูปที่ 15, 24, 36) word for word; `extra` items sit under "เมนูเพิ่มเติม" (D-042).
// D-074: หน้าหลัก is the public home page in every zone; the institution/staff overview moved to ภาพรวม.
const HOME: NavItem = { path: 'home', label: 'หน้าหลัก', href: '/' }
export const ME_NAV: NavItem[] = [
  { path: 'dashboard', label: 'หน้าหลัก' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว' },
  { path: 'upload', label: 'อัปโหลดเกียรติบัตร' },
  { path: 'documents', label: 'ตรวจสอบเอกสาร' },
  { path: 'institutions', label: 'สถาบันของฉัน', extra: true },
  { path: 'settings', label: 'ตั้งค่า', extra: true },
]

export const INSTITUTION_NAV: NavItem[] = [
  HOME,
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS, tabs: { templates: 'แม่แบบเกียรติบัตร' } },
  { path: 'issue', label: 'อัปโหลดเกียรติบัตร', memberRoles: ISSUERS },
  { path: 'issued', label: 'เอกสารที่อัปโหลด', memberRoles: ISSUERS },
  { path: 'revoke', label: 'เพิกถอนเกียรติบัตร', memberRoles: ISSUERS },
  { path: 'requests', label: 'คำขอเข้าร่วมสถาบัน', memberRoles: INST_ADMINS, extra: true },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS, extra: true, tabs: { requests: 'คำขอเข้าร่วมสถาบัน' } },
  { path: 'audit', label: 'ประวัติการทำรายการ', memberRoles: INST_ADMINS, extra: true },
  { path: 'jobs', label: 'งานออกเกียรติบัตรหลายใบ', memberRoles: ISSUERS, extra: true },
  { path: 'templates', label: 'แม่แบบเกียรติบัตร', memberRoles: INST_ADMINS, extra: true },
]

export const ADMIN_NAV: NavItem[] = [
  HOME,
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'institutions', label: 'รายชื่อสถาบัน' },
  { path: 'users', label: 'รายชื่อสมาชิก' },
  { path: 'requests', label: 'คำขอยืนยันสถานะ' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว', extra: true },
  { path: 'upload', label: 'อัปโหลดไฟล์', extra: true },
  { path: 'documents', label: 'ไฟล์ของฉัน', extra: true },
  { path: 'settings', label: 'ตั้งค่า', extra: true },
  { path: 'logs', label: 'ประวัติการทำรายการ', extra: true }, // menu keeps one line; the page title says "และรายงาน"
  { path: 'files', label: 'คลังไฟล์', extra: true },
  { path: 'admins', label: 'เจ้าหน้าที่ระบบ', platformRoles: ['super_admin'], extra: true },
  { path: 'system', label: 'ตั้งค่าระบบ', platformRoles: ['super_admin'], extra: true },
]

export function visibleNav(nav: NavItem[], role: UserRole, memberRole?: MemberRole): NavItem[] {
  return nav.filter(
    (n) =>
      (!n.platformRoles || n.platformRoles.includes(role)) &&
      (!n.memberRoles || (memberRole !== undefined && n.memberRoles.includes(memberRole))),
  )
}
