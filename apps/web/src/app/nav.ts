import type { MemberRole, UserRole } from '../features/auth/session'

/** href: a link out of the zone (no route of its own), e.g. หน้าหลัก = the public home page (D-074). */
export type NavItem = { path: string; label: string; href?: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[]; group?: string; title?: string; tabs?: Record<string, string> }

const INST_ADMINS: MemberRole[] = ['owner', 'admin']
export const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']

// Main menus follow the thesis book (บทที่ 2, รูปที่ 15, 24, 36) word for word; items with a `group` follow under that heading (D-042).
// The staff menu keeps the words of the book, in the order of the work and in three groups (D-085).
// D-085 is the exception: the institution menu, and one folder (แฟ้มสะสมผลงาน / ไฟล์ของฉัน) where the book has two pages.
// D-074: หน้าหลัก is the public home page (a menu item for staff, the logo for an institution); their overview is ภาพรวม.
const MORE = 'เมนูเพิ่มเติม'
const TOP_ONLY = 'เฉพาะผู้ดูแลระบบสูงสุด'
const MINE = 'บัญชีของฉัน'
const HOME: NavItem = { path: 'home', label: 'หน้าหลัก', href: '/' }
export const ME_NAV: NavItem[] = [
  { path: 'dashboard', label: 'หน้าหลัก' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว' },
  { path: 'documents', label: 'แฟ้มสะสมผลงาน' },
  { path: 'institutions', label: 'สถาบันของฉัน', group: MORE },
  { path: 'settings', label: 'ตั้งค่า', group: MORE },
]

// D-085: five items for the institution instead of eleven; หน้าหลัก is the logo.
export const INSTITUTION_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'certificates', label: 'เกียรติบัตร', memberRoles: ISSUERS },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS, tabs: { requests: 'คำขอเข้าร่วมสถาบัน' } },
  { path: 'audit', label: 'ประวัติ', title: 'ประวัติการทำรายการ', memberRoles: INST_ADMINS },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS, tabs: { templates: 'แม่แบบเกียรติบัตร' } },
]

export const ADMIN_NAV: NavItem[] = [
  HOME,
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'requests', label: 'คำขอยืนยันสถานะ' },
  { path: 'users', label: 'รายชื่อสมาชิก' },
  { path: 'institutions', label: 'รายชื่อสถาบัน' },
  { path: 'files', label: 'คลังไฟล์' },
  { path: 'logs', label: 'ประวัติการทำรายการ' }, // menu keeps one line; the page title says "และรายงาน"
  { path: 'admins', label: 'เจ้าหน้าที่ระบบ', platformRoles: ['super_admin'], group: TOP_ONLY },
  { path: 'system', label: 'ตั้งค่าระบบ', platformRoles: ['super_admin'], group: TOP_ONLY },
  { path: 'profile', label: 'ข้อมูลส่วนตัว', group: MINE },
  { path: 'documents', label: 'ไฟล์ของฉัน', group: MINE },
  { path: 'settings', label: 'ตั้งค่า', group: MINE },
]

export function visibleNav(nav: NavItem[], role: UserRole, memberRole?: MemberRole): NavItem[] {
  return nav.filter(
    (n) =>
      (!n.platformRoles || n.platformRoles.includes(role)) &&
      (!n.memberRoles || (memberRole !== undefined && n.memberRoles.includes(memberRole))),
  )
}
