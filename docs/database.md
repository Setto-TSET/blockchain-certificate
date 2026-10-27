# ฐานข้อมูล CertChain (Phase 1)

> ที่มา: `supabase/migrations/0001_init.sql`, `0002_extensions.sql` — แก้ schema ต้องแก้ไฟล์นี้ด้วย
> ใช้ประกอบบทที่ 3 (ER diagram + ตารางอธิบาย) และภาคผนวก

## ER diagram

```mermaid
erDiagram
  auth_users ||--|| profiles : "สร้างอัตโนมัติเมื่อสมัคร"
  profiles ||--o{ institutions : "owner_id"
  institutions ||--o{ institution_members : ""
  profiles ||--o{ institution_members : "user_id"
  institutions ||--o{ invitations : ""
  profiles ||--o| wallets : ""
  institutions ||--o{ certificates : ""
  profiles ||--o{ certificates : "student_id / issued_by"
  certificate_templates |o--o{ certificates : "template_id"
  institutions ||--o{ certificate_templates : ""
  profiles ||--o{ portfolio_items : "student_id"
  institutions ||--o{ verification_requests : ""
  institutions ||--o{ institution_docs : ""
  institutions ||--o{ issue_jobs : ""
  issue_jobs ||--o{ issue_job_items : ""
  certificates |o--o{ issue_job_items : "certificate_id"
  profiles ||--o{ notifications : ""
  profiles ||--o{ login_events : ""
```

ตารางที่ไม่มีความสัมพันธ์: `audit_logs` (อ้างถึงสิ่งต่าง ๆ ผ่าน `target_type`+`target_id`), `chain_txs` (`ref_id`), `system_wallet_state` (แถวเดียว), `rate_limits`, `system_config`

## คำอธิบายตาราง

| ตาราง | เก็บอะไร | ใครเขียน |
|---|---|---|
| `profiles` | ข้อมูลผู้ใช้ทุกบทบาท, บทบาท, ความเป็นส่วนตัว, การยินยอม | ผู้ใช้แก้ได้เฉพาะคอลัมน์ข้อมูลส่วนตัว; บทบาท/สถานะผ่าน API |
| `institutions` | สถาบันผู้ออกใบรับรอง + สถานะอนุมัติ | ผู้ดูแลสถาบันแก้ได้เฉพาะ `contact_email` และ `website`; `name`/`address`/`logo_url` ผ่าน API ที่รีเซ็ตสถานะเป็น pending; สร้าง/อนุมัติผ่าน API |
| `institution_members` | สมาชิกในสถาบัน + บทบาทในสถาบัน | ผู้ใช้ส่งคำขอเข้าร่วมได้; อื่น ๆ ผ่าน API |
| `invitations` | รหัส/ลิงก์เชิญเข้าสถาบัน | API |
| `wallets` | กระเป๋าดิจิทัลของบัญชี (กุญแจเข้ารหัส) | API เท่านั้น — ไคลเอนต์อ่านไม่ได้ |
| `certificates` | ใบรับรอง (สำเนาจากบล็อกเชน) | API |
| `certificate_templates` | แม่แบบใบรับรองของสถาบัน | (Phase 6) |
| `portfolio_items` | ผลงานที่ผู้ใช้อัปโหลดเอง | อัปโหลดผ่าน API (สแกนไฟล์); เจ้าของแก้ชื่อ/ซ่อน/ลบได้ |
| `verification_requests` | คำขออนุมัติสถาบัน | API |
| `institution_docs` | หลักฐานยืนยันสถาบัน | API |
| `issue_jobs`, `issue_job_items` | งานออกใบรับรองหลายใบ + รายแถว | API |
| `chain_txs` | ทุกรายการบันทึกบนบล็อกเชน | API |
| `system_wallet_state` | nonce ของกระเป๋าระบบ (แถวเดียว) | API (`reserve_nonce`) |
| `notifications` | การแจ้งเตือนในแอป | API (`notify.ts`) + trigger ผูกใบ (0009); ผู้ใช้กดอ่านแล้วได้ |
| `login_events` | ประวัติการเข้าสู่ระบบ | API |
| `audit_logs` | ประวัติการทำรายการ | API |
| `rate_limits` | ตัวนับจำกัดความถี่ | API (`check_rate_limit`) |
| `system_config` | ค่าตั้งระบบ | API |

## ความปลอดภัยระดับแถว (สรุป — รายละเอียดใน `supabase/tests/*.test.sql`)
- ทุกตารางเปิด RLS และปิดสิทธิ์เขียนของไคลเอนต์เป็นค่าเริ่มต้น เปิดทีละคอลัมน์ด้วย `GRANT` (D-010)
- ตั้งแต่ 0003 วัตถุใหม่ใน `public` ไม่มีสิทธิ์ไคลเอนต์เป็นค่าเริ่มต้น และฟังก์ชันไม่มี PUBLIC EXECUTE (global): ตาราง/view ใหม่ต้อง `grant select ... to anon/authenticated` ตามที่ตั้งใจ และฟังก์ชันใหม่ (RLS helper, RPC) ต้อง `grant execute ... to authenticated/anon/service_role` ไม่เช่นนั้น policy จะ fail ด้วย 42501 (Since 0003, objects created in public get no client privileges by default.)
- การทดสอบ pgTAP ครอบคลุม: ผู้เรียน, สมาชิกสถาบัน, เจ้าของสถาบัน, เจ้าหน้าที่ระบบ, ผู้ไม่เข้าสู่ระบบ — ใช้เป็นตาราง RLS matrix ในบทที่ 4 (การทดลองที่ 5)
- ผูกใบรับรองกับบัญชี (0009, D-034): จับคู่เฉพาะบัญชีที่ยืนยันอีเมลแล้ว (`confirmed_profile_id`, service role) และ trigger บน `auth.users` ผูกใบที่ออกไว้ล่วงหน้าเมื่อยืนยันอีเมล; pgTAP ทดสอบว่าบัญชีที่ยังไม่ยืนยันอ่าน/รับใบของอีเมลนั้นไม่ได้
- ผู้ไม่ได้เข้าสู่ระบบ (0008, D-031): อ่าน `institutions` ที่อนุมัติแล้วได้เฉพาะคอลัมน์สาธารณะ (ไม่มี `owner_id`/`wallet_address`); ค้นหาคนผ่าน `search_public_profiles(p_query)` (เฉพาะ visibility = public); แฟ้มที่แชร์ `/p/:slug` อ่านผ่าน API `public-portfolio` (service role)
