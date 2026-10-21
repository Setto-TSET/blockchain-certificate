# W4 D2 — อีเมลแจ้งเตือน + claim flow (ยืดข้อ 1–2)

วันที่: 2026-10-21 · spec: `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` §3 (ยืด 1–2) · ตัดสินใจ: D-032

## ขอบเขต
- ทำ: อีเมล + แจ้งเตือนในแอป เมื่อออกใบรับรอง / เพิกถอน / อนุมัติ-ไม่อนุมัติ-ระงับสถาบัน; ผูกใบให้ผู้รับที่สมัครทีหลังเมื่อยืนยันอีเมล
- ไม่ทำ: `update-recipient`, กระดิ่ง/หน้า `/notifications` (ยืดข้อ 8), อีเมลแจ้ง login จากอุปกรณ์ใหม่

## งาน
1. ✅ migration `0009_claim_certificates.sql`: `confirmed_profile_id`, trigger `on_auth_user_created_claim`, trigger `cert_owner_status`, index ใบที่ยังไม่มีเจ้าของ + pgTAP `0009_claim_certificates.test.sql`
2. ✅ `apps/api/src/lib/mailer.ts` (Resend HTTP API), `emails.ts` (template ไทย, escape), `notify.ts` (`notifier()` + `supabaseNotifyStore`)
3. ✅ เรียก notifier ใน `issue` (รวม retry), `revoke`, `institution`, `reconcile` — เฉพาะเมื่อ conditional update เปลี่ยนสถานะได้จริง
4. ✅ `studentIdByEmail` เรียก `confirmed_profile_id` (ด่านความปลอดภัย: บัญชีที่ยังไม่ยืนยันรับใบไม่ได้)
5. ✅ เอกสาร: `docs/api.md`, `docs/database.md`, PROJECT_PLAN §7/§11.3, D-032, PROGRESS

## เกณฑ์ผ่าน
- `pnpm -C apps/api test` + `typecheck` ผ่าน; pgTAP 0001–0009 ผ่าน
- 👤 บน Supabase จริง: push 0009, ออกใบให้อีเมลที่ยังไม่มีบัญชี → ได้อีเมล → สมัคร + ยืนยันอีเมล → ใบอยู่ในแฟ้มสะสมผลงาน (ต้องตั้ง `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` ใน Vercel `certchain-api`)
