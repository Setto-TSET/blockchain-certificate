import type { MemberRole, UserRole } from '../features/auth/session'
import type { CertStatus } from '../services/certificates'
import type { InstStatus } from '../services/institutions'

// GLOSSARY.md §3
export const USER_ROLE_LABEL: Record<UserRole, string> = {
  learner: 'นักเรียน/นักศึกษา',
  educator: 'ครู/อาจารย์',
  institution_admin: 'ผู้ดูแลสถาบัน',
  platform_admin: 'เจ้าหน้าที่ระบบ',
  super_admin: 'ผู้ดูแลระบบสูงสุด',
}

// GLOSSARY.md §2 — public verification outcomes (label + the explanation shown beside it)
export type SealStatus = 'verified' | 'revoked' | 'expired' | 'unverified'
export const SEAL_STATUS: Record<SealStatus, { label: string; detail: string }> = {
  verified: { label: 'ตรวจสอบแล้ว', detail: 'เอกสารนี้ออกโดยสถาบันจริงและยังมีผลอยู่' },
  revoked: { label: 'ถูกเพิกถอน', detail: 'สถาบันได้ยกเลิกเอกสารนี้แล้ว' },
  expired: { label: 'หมดอายุ', detail: 'เอกสารถูกต้อง แต่เลยวันที่มีผลแล้ว' },
  unverified: { label: 'ไม่พบข้อมูล', detail: 'ไม่พบเอกสารนี้ในระบบ อาจถูกแก้ไขหรือไม่ได้ออกผ่านระบบ' },
}

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'เจ้าของบัญชีสถาบัน',
  admin: 'ผู้ดูแลสถาบัน',
  issuer: 'ผู้มีสิทธิ์ออกใบรับรอง',
  member: 'สมาชิก',
}

// GLOSSARY.md §2 + §7
export const CERT_STATUS_LABEL: Record<CertStatus, string> = {
  verified: '✅ ตรวจสอบแล้ว',
  revoked: '❌ ถูกเพิกถอน',
  unclaimed: 'รอผู้รับเข้าใช้งาน',
  pending: 'กำลังบันทึกลงบล็อกเชน',
  failed: 'บันทึกไม่สำเร็จ',
}

export const INST_STATUS_LABEL: Record<InstStatus, string> = {
  pending: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  suspended: 'ถูกระงับ',
}

// GLOSSARY.md §7 (2026-10-18)
export const VISIBILITY_LABEL: Record<'public' | 'link_only' | 'private', string> = {
  public: 'เปิดให้ทุกคน',
  link_only: 'เฉพาะคนที่มีลิงก์',
  private: 'เฉพาะฉัน',
}

export const EDUCATION_LEVEL_LABEL: Record<'secondary' | 'higher' | 'other', string> = {
  secondary: 'มัธยมศึกษา',
  higher: 'อุดมศึกษา',
  other: 'อื่น ๆ',
}
