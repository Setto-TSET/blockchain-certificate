import type { MemberRole, UserRole } from '../features/auth/session'
import type { CertStatus } from '../services/certificates'
import type { InstStatus } from '../services/institutions'

// GLOSSARY.md §3
export const USER_ROLE_LABEL: Record<UserRole, string> = {
  learner: 'ผู้ใช้ทั่วไป/นักเรียน',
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
  similar: { label: 'ใกล้เคียงต้นฉบับ', detail: 'ไฟล์นี้ไม่ใช่ไฟล์ต้นฉบับ ภาพส่วนใหญ่ตรงกับต้นฉบับ จุดที่ต่างแสดงไว้ในภาพ โปรดเทียบไฟล์กับข้อมูลเกียรติบัตรด้านล่างอีกครั้ง' },
  mismatch: { label: 'ไม่ตรงกับต้นฉบับ', detail: 'ไฟล์นี้อ้างถึงเกียรติบัตรที่มีอยู่จริง แต่เนื้อหาต่างจากต้นฉบับ อาจถูกแก้ไข ปลอมแปลง หรือมีรอยเขียนทับข้อมูลสำคัญ' },
  no_compare: { label: 'เทียบกับต้นฉบับไม่ได้', detail: 'ไฟล์นี้อ้างถึงเกียรติบัตรที่มีอยู่จริง แต่ระบบเทียบเนื้อหากับต้นฉบับไม่ได้ โปรดเทียบไฟล์กับข้อมูลเกียรติบัตรด้านล่าง หรือขอลิงก์แชร์จากเจ้าของ' },
}

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'เจ้าของบัญชีสถาบัน',
  admin: 'ผู้ดูแลสถาบัน',
  issuer: 'ผู้มีสิทธิ์ออกเกียรติบัตร',
  member: 'สมาชิก',
}

// GLOSSARY.md §2 + §7
/** A certificate with one of these was issued. Not by `issued_at`: a retry writes it before it has worked, so a failed row has one too. */
export const ISSUED_STATUSES: CertStatus[] = ['verified', 'unclaimed', 'revoked']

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

/** A suspended institution that was never approved was refused at review (GLOSSARY §7 "ไม่อนุมัติ", D-030). */
export const wasRefused = (i: { status: InstStatus; approved_at: string | null }) => i.status === 'suspended' && !i.approved_at
export const instStatusLabel = (i: { status: InstStatus; approved_at: string | null }) => (wasRefused(i) ? 'ไม่อนุมัติ' : INST_STATUS_LABEL[i.status])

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
  'member.reject': 'ปฏิเสธคำขอเข้าร่วมสถาบัน',
  'member.verify': 'ยืนยันสถานะสมาชิก',
  'member.join_request': 'ขอเข้าร่วมสถาบัน',
  'member.join_cancel': 'ยกเลิกคำขอเข้าร่วมสถาบัน',
  'institution.signature': 'เปลี่ยนลายเซ็นผู้ลงนาม',
  'institution.template_defaults': 'เปลี่ยนค่าเริ่มต้นของแม่แบบเกียรติบัตร',
  'certificate.claim': 'รับเกียรติบัตรเข้าบัญชี',
  'user.suspend': 'ระงับบัญชีผู้ใช้',
  'user.unsuspend': 'คืนสถานะบัญชีผู้ใช้',
  'user.verify': 'ยืนยันสถานะผู้ใช้',
  'user.verify_reject': 'ปฏิเสธคำขอยืนยันสถานะ',
  'user.delete': 'ลบบัญชีผู้ใช้',
  'user.delete_self': 'ลบบัญชีของตัวเอง',
  'user.two_factor_on': 'เปิดการยืนยันตัวตนสองขั้นตอน',
  'user.two_factor_off': 'ปิดการยืนยันตัวตนสองขั้นตอน',
  'platform_admin.add': 'เพิ่มเจ้าหน้าที่ระบบ',
  'platform_admin.remove': 'ถอดเจ้าหน้าที่ระบบ',
  'export_report': 'ส่งออกรายงาน',
  'file.trash': 'ย้ายไฟล์ไปถังขยะ',
  'file.restore': 'กู้คืนไฟล์',
  'file.purge': 'ลบไฟล์ถาวร',
  'file.verify': 'ยืนยันไฟล์',
  'file.reject': 'ไม่ผ่านการตรวจไฟล์',
  'file.anchor': 'บันทึกไฟล์ลงบล็อกเชน',
  'image.avatar': 'เปลี่ยนรูปโปรไฟล์',
  'share.create': 'สร้างลิงก์แชร์ผลงาน',
  'share.create_bundle': 'สร้างลิงก์แชร์หลายเอกสาร',
  'share.revoke': 'ยกเลิกลิงก์แชร์ผลงาน',
  'image.logo': 'เปลี่ยนโลโก้สถาบัน',
  'image.remove': 'ลบรูปโปรไฟล์หรือโลโก้',
  'delete.portfolio_items': 'ลบผลงาน',
  'delete.certificates': 'ลบข้อมูลเกียรติบัตร',
  'delete.institutions': 'ลบสถาบัน',
  'delete.profiles': 'ลบบัญชีผู้ใช้ถาวร',
  'delete.share_links': 'ลบลิงก์แชร์',
  'delete.institution_docs': 'ลบเอกสารสถาบัน',
  'delete.certificate_templates': 'ลบแม่แบบเกียรติบัตร',
  'verify.code': 'ตรวจด้วยรหัสหรือคิวอาร์โค้ด',
  'verify.file': 'ตรวจด้วยไฟล์',
  'verify.copy': 'ตรวจด้วยไฟล์สำเนาหรือรูปถ่าย',
  'image.cert_background': 'อัปโหลดแบบเกียรติบัตร',
  upload_rejected: 'ปฏิเสธไฟล์ที่อัปโหลด',
  login: 'เข้าสู่ระบบ',
}
export const auditActionLabel = (a: string): string => AUDIT_ACTION_LABEL[a] ?? 'การทำรายการอื่น'
