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

// Copies that are not the original file (D-035, GLOSSARY §2). Never shown with the ✅ seal.
export type CopyLevel = 'content_match' | 'similar' | 'mismatch' | 'no_compare'
export const COPY_LEVEL: Record<CopyLevel, { label: string; detail: string }> = {
  content_match: { label: 'เนื้อหาตรงกับต้นฉบับ', detail: 'ไฟล์นี้ไม่ใช่ไฟล์ต้นฉบับ แต่ข้อความและภาพตรงกับต้นฉบับที่บันทึกบนบล็อกเชน' },
  similar: { label: 'ใกล้เคียงต้นฉบับ', detail: 'ไฟล์นี้ไม่ใช่ไฟล์ต้นฉบับ ภาพส่วนใหญ่ตรงกับต้นฉบับ จุดที่ต่างแสดงไว้ด้านล่าง โปรดเทียบด้วยตาอีกครั้ง' },
  mismatch: { label: 'ไม่ตรงกับต้นฉบับ', detail: 'ไฟล์นี้อ้างถึงใบรับรองที่มีอยู่จริง แต่เนื้อหาต่างจากต้นฉบับ อาจถูกแก้ไข ปลอมแปลง หรือมีรอยเขียนทับข้อมูลสำคัญ' },
  no_compare: { label: 'เทียบกับต้นฉบับไม่ได้', detail: 'ไฟล์นี้อ้างถึงใบรับรองที่มีอยู่จริง แต่ระบบเทียบเนื้อหากับต้นฉบับไม่ได้ โปรดเปิดต้นฉบับแล้วเทียบด้วยตา' },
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
