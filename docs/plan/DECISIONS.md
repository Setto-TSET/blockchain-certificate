# DECISIONS.md — บันทึกการตัดสินใจ (CertChain)

> **Claude Code: อ่านก่อนถามอะไรที่อาจเคยตัดสินไปแล้ว — ห้ามถามซ้ำ**
> ทุกครั้งที่ตัดสินใจใหม่ หรือเบี่ยงจาก `PROJECT_PLAN.md` → เพิ่มแถวที่นี่ (ไม่ลบของเก่า ถ้าเปลี่ยนใจให้เพิ่มแถวใหม่แล้วมาร์คของเก่าว่า superseded)
> ไฟล์นี้ใช้เขียนบท "การออกแบบระบบ" ในเล่มได้โดยตรง เพราะมีเหตุผลกำกับทุกข้อ

## ชุดคำถามเริ่มต้น (PROJECT_PLAN.md §0)

| # | เรื่อง | เลือก | เหตุผล | วันที่ |
|---|---|---|---|---|
| 1 | โมเดล login | รหัสผ่าน + OTP อีเมล (บังคับ 2 ขั้นสำหรับสถาบัน/ผู้มีสิทธิ์ออกใบรับรอง/แอดมิน) | คุ้นเคยกว่า passwordless | 2026-10-13 |
| 2 | ผู้ส่งอีเมล | Resend | free 3,000 ฉบับ/เดือน, ตั้งเป็น SMTP ของ Supabase ได้ | 2026-10-13 |
| 3 | Wallet model | custodial (system wallet ส่ง tx + จ่าย gas) | ผู้ใช้ไม่ต้องมี MetaMask | 2026-10-13 |
| 4 | `issueBatch` ใน contract | มี (UI batch เลื่อนไปหลัง 16 พ.ย.) | ใช้ทดลอง gas ในเล่ม | 2026-10-13 |
| 5 | `expires_at` บนเชน | ไม่เก็บ (DB + PDF) | ลด gas, ไม่จำเป็นต่อการตรวจสอบ | 2026-10-13 |
| 6 | Rate limit | ตาราง Postgres (`rate_limits`) | ไม่เพิ่ม service | 2026-10-13 |
| 7 | Hosting web | Vercel | free tier, preview URL ต่อ PR | 2026-10-13 |
| 8 | Chain | Sepolia | testnet หลักของ Ethereum, faucet หาง่าย | 2026-10-13 |
| 9 | Virus scan | magic bytes + MIME + ขนาด (ClamAV หลัง 16 พ.ย.) | พอสำหรับ MVP | 2026-10-13 |

## การตัดสินใจระหว่างทาง

| # | วันที่ | เรื่อง | เลือกอะไร | ทางเลือกที่ไม่เอา + เหตุผล | กระทบเอกสารส่วนไหน |
|---|---|---|---|---|---|
| D-001 | 2026-10-13 | ไทม์ไลน์/scope | MVP บางพอดี 100 ชม. ถึง 16 พ.ย. 2569, ผู้ใช้คนเดียว (เพื่อน = โบนัส), fullstack ทีละฟีเจอร์ | แผนเต็ม ~200 ชม. ไม่ทัน | WORKFLOW (ไทม์ไลน์), spec 2026-10-13 |
| D-002 | 2026-10-13 | Prototype | ย้ายไป `prototype/` ใช้อ้างอิง UI เท่านั้น, สร้าง `apps/web` ใหม่ | ต่อยอด class component เดียว — ต้องรื้ออยู่ดี | §4 |
| D-003 | 2026-10-13 | สิทธิ์เขียนของ client | client เขียนได้เฉพาะคอลัมน์ที่อนุญาตของ profile ตัวเอง, ที่อยู่ใน profile_private, portfolio_items ของตัวเอง, ข้อมูลทั่วไปของสถาบัน (inst admin) — นอกนั้นผ่าน Edge Function | แผนเดิมมี policy "staff all"/"inst admin update" ทั้งแถว → แอดมินสถาบันตั้ง `status='approved'` เองได้ | §5 |
| D-004 | 2026-10-13 | ข้อมูลส่วนตัว | ย้าย `email`, `address` ไป `profile_private` (อ่านได้เฉพาะเจ้าของ) | profiles อ่านได้สาธารณะ → อีเมลรั่ว | §5 |
| D-005 | 2026-10-13 | role ตอนสมัคร | trigger รับ role จาก metadata เฉพาะ learner/educator/institution_admin อื่น ๆ → learner | ป้องกันสมัครเป็น super_admin เอง | §5, §10.2 |
| D-006 | 2026-10-13 | กันแก้ role | ใช้ column grant (ไม่ grant update คอลัมน์ `role`) แทน trigger `prevent_role_change` | native, ครอบคลุม `is_active` ด้วย | §10.2 |
| D-007 | 2026-10-13 | Hash ซ้ำ | `certificates.doc_hash` เป็น unique constraint | บังคับที่ DB ไม่พึ่งโค้ด | §10.3 |
| D-008 | 2026-10-13 | Bucket portfolio | private + signed URL (แผนเดิม public read) | ผู้ใช้ตั้งความเป็นส่วนตัวได้จริง | §5 Storage |
| D-009 | 2026-10-13 | เวอร์ชันเครื่องมือ | React 19, React Router 8, Vite 8, Tailwind 4 (`@theme` ใน CSS), zod 4, lint = oxlint (ค่าเริ่มต้นของ template); TypeScript: web ~6.0 (template), contracts ~5.9 (Hardhat 2/ts-node ต้องใช้ TS JS API), shared ^7 (ใช้แค่ `tsc --noEmit`); Hardhat 2.29 + toolbox 5 + pin chai@4 (peer ของ toolbox); Node 24 ใน CI | เวอร์ชันปัจจุบัน; Hardhat 2 ตรงกับโค้ดอ้างอิง §15.2 | §2, §15 |
| D-010 | 2026-10-13 | ฟังก์ชัน service | `reserve_nonce`, `check_rate_limit` revoke execute จาก anon/authenticated | ไม่งั้นใครก็เรียกผ่าน RPC แล้วเลื่อน nonce/ปั่น rate limit ได้ | §15.4 |
| D-011 | 2026-10-13 | npm audit ใน CI | high/critical ใน web+shared+root = CI fail; contracts (Hardhat 2 toolchain) = รายงานอย่างเดียว; ย้าย Hardhat 3 หลัง 16 พ.ย. | override ปิดไม่หมด (braces ไม่มี patch), Hardhat 3 ตอนนี้กินเวลา M1 2–3 ชม.; toolchain ใช้แค่ compile/test ไม่ติดไปกับเว็บ | §15.10 |
| D-012 | 2026-10-13 | can_issue | `can_issue` ต้องการ institution `status='approved'` | สถาบัน pending/suspended ออกใบรับรองไม่ได้ | §10 |
| D-013 | 2026-10-13 | portfolio file_path | CHECK ว่า segment แรกของ `file_path` = `student_id` + insert grant จำกัดคอลัมน์ | กัน path ชี้ไปไฟล์ของคนอื่น | §5 Storage |
| D-014 | 2026-10-13 | avatars select | เพิ่ม owner select policy บน avatars | จำเป็นสำหรับ update/delete ไฟล์ตัวเอง | §5 Storage |
| D-015 | 2026-10-13 | ชื่อสถาบัน | `name` ไม่ให้ client แก้ (กันปลอมเป็นสถาบันอื่นหลังอนุมัติ); เปลี่ยนชื่อผ่าน Edge Function → status กลับเป็น pending | anti-impersonation | §10 |
| D-016 | 2026-10-13 | สถานะ rejected | `inst_status` เพิ่ม `'rejected'` + `verification_requests.reject_reason` | ต้องมีสถานะปฏิเสธพร้อมเหตุผล | §5 |
| D-017 | 2026-10-13 | default privileges | revoke default privileges ของ object ใหม่ใน public จาก anon/authenticated/public | object ใหม่เริ่มต้นไม่มีสิทธิ์ client; แต่ละ migration grant เอง | §10 |

## การเบี่ยงจากแผน (Deviation Log)

| วันที่ | แผนเดิมว่า | ทำจริงว่า | เพราะอะไร | อัปเดต PROJECT_PLAN แล้ว? |
|---|---|---|---|---|
| | | | | |
| 2026-10-13 | upload ไฟล์ portfolio ผ่าน Edge Function | M0: client อัปโหลดเข้า storage ตรง; M3-4 ต้องแทนด้วย Edge Function `upload-file` + ตรวจ magic bytes และลบ client insert policies | ทำ M0 ให้เสร็จเร็ว | ยัง |
| 2026-10-13 | (ไม่ได้ระบุ) | ผู้ออกใบรับรองยังอ่านใบรับรองที่ตนออกได้หลังออกจากสถาบัน; ทบทวนใน M3-2 | ยังไม่กระทบ M0 | ยัง |
