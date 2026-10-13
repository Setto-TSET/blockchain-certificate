import type { MemberRole, UserRole } from '../features/auth/session'

// GLOSSARY.md §3
export const USER_ROLE_LABEL: Record<UserRole, string> = {
  learner: 'นักเรียน/นักศึกษา',
  educator: 'ครู/อาจารย์',
  institution_admin: 'ผู้ดูแลสถาบัน',
  platform_admin: 'เจ้าหน้าที่ระบบ',
  super_admin: 'ผู้ดูแลระบบสูงสุด',
}

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'เจ้าของบัญชีสถาบัน',
  admin: 'ผู้ดูแลสถาบัน',
  issuer: 'ผู้มีสิทธิ์ออกใบรับรอง',
  member: 'สมาชิก',
}
