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
  issuer: 'ผู้มีสิทธิ์ออกเกียรติบัตร',
  member: 'สมาชิก',
}

// GLOSSARY.md §2 + §7
export const CERT_STATUS_LABEL: Record<CertStatus, string> = {
  verified: 'ตรวจสอบแล้ว',
  revoked: 'ถูกเพิกถอน',
  unclaimed: 'รอผู้รับเข้าใช้งาน',
  pending: 'กำลังบันทึกลงบล็อกเชน',
  failed: 'บันทึกไม่สำเร็จ',
}

export const INST_STATUS_LABEL: Record<InstStatus, string> = {
  pending: 'รอการยืนยัน',
  approved: 'ผ่านการยืนยัน',
  suspended: 'ยกเลิกสถานะแล้ว',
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

/** audit_logs.action → plain Thai (GLOSSARY). Unknown actions fall back to a neutral phrase, never the raw code. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'certificate.create': 'สร้างเกียรติบัตร',
  'certificate.issue': 'บันทึกเกียรติบัตรลงบล็อกเชน',
  'certificate.retry': 'ลองบันทึกเกียรติบัตรอีกครั้ง',
  'certificate.revoke.requested': 'ส่งคำขอเพิกถอนเกียรติบัตร',
  'certificate.revoke': 'เพิกถอนเกียรติบัตร',
  'institution.approve.requested': 'ส่งคำขออนุมัติสถาบัน',
  'institution.approve': 'อนุมัติสถาบัน',
  'institution.suspend.requested': 'ส่งคำขอระงับสถาบัน',
  'institution.suspend': 'ระงับสถาบัน',
  'member.invite': 'สร้างรหัสเชิญ',
  'member.join': 'เข้าร่วมสถาบันด้วยรหัสเชิญ',
  'member.approve': 'อนุมัติสมาชิก',
  'member.set_role': 'เปลี่ยนบทบาทสมาชิก',
  'member.remove': 'ถอดสมาชิกออก',
  'user.suspend': 'ระงับบัญชีผู้ใช้',
  'user.unsuspend': 'คืนสถานะบัญชีผู้ใช้',
  'platform_admin.add': 'เพิ่มเจ้าหน้าที่ระบบ',
  'platform_admin.remove': 'ถอดเจ้าหน้าที่ระบบ',
  'export_report': 'ส่งออกรายงาน',
  'file.trash': 'ย้ายไฟล์ไปถังขยะ',
  'file.restore': 'กู้คืนไฟล์',
  'file.purge': 'ลบไฟล์ถาวร',
  'image.avatar': 'เปลี่ยนรูปโปรไฟล์',
  'share.create': 'สร้างลิงก์แชร์ผลงาน',
  'share.revoke': 'ยกเลิกลิงก์แชร์ผลงาน',
  'image.logo': 'เปลี่ยนโลโก้สถาบัน',
  upload_rejected: 'ปฏิเสธไฟล์ที่อัปโหลด',
  login: 'เข้าสู่ระบบ',
}
export const auditActionLabel = (a: string): string => AUDIT_ACTION_LABEL[a] ?? 'การทำรายการอื่น'
