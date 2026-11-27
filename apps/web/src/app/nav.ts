import type { MemberRole, UserRole } from '../features/auth/session'

export type NavItem = { path: string; label: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[] }

const INST_ADMINS: MemberRole[] = ['owner', 'admin']
const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']

export const ME_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'documents', label: 'แฟ้มสะสมผลงาน' },
  { path: 'upload', label: 'อัปโหลดผลงาน' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว' },
  { path: 'institutions', label: 'สถาบันของฉัน' },
  { path: 'settings', label: 'ตั้งค่า' },
]

export const INSTITUTION_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'issue', label: 'ออกใบรับรอง', memberRoles: ISSUERS },
  { path: 'issued', label: 'ใบรับรองที่ออกแล้ว', memberRoles: ISSUERS },
  { path: 'jobs', label: 'งานออกใบรับรองหลายใบ', memberRoles: ISSUERS },
  { path: 'revoke', label: 'เพิกถอนใบรับรอง', memberRoles: ISSUERS },
  { path: 'templates', label: 'แม่แบบใบรับรอง', memberRoles: INST_ADMINS },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS },
  { path: 'audit', label: 'ประวัติการทำรายการ', memberRoles: INST_ADMINS },
]

export const ADMIN_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'requests', label: 'คำขออนุมัติสถาบัน' },
  { path: 'institutions', label: 'สถาบัน' },
  { path: 'users', label: 'ผู้ใช้' },
  { path: 'logs', label: 'ประวัติการทำรายการและรายงาน' },
  { path: 'files', label: 'คลังไฟล์' },
  { path: 'admins', label: 'เจ้าหน้าที่ระบบ', platformRoles: ['super_admin'] },
  { path: 'system', label: 'ตั้งค่าระบบ', platformRoles: ['super_admin'] },
]

export function visibleNav(nav: NavItem[], role: UserRole, memberRole?: MemberRole): NavItem[] {
  return nav.filter(
    (n) =>
      (!n.platformRoles || n.platformRoles.includes(role)) &&
      (!n.memberRoles || (memberRole !== undefined && n.memberRoles.includes(memberRole))),
  )
}
