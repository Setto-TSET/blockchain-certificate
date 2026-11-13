# บัญชีทดสอบ (seed `--dev`)

สร้างด้วย `pnpm -C apps/api seed --dev --allow-remote` (สร้างซ้ำได้ ไม่ซ้อน) — สร้างบน Supabase `pnynjlyxlzsauinsqiog` แล้วเมื่อ 2026-10-21

**รหัสผ่าน:** ทุกบัญชี `@certchain.test` ใช้ค่า `SEED_DEV_PASSWORD` ใน `.env` ที่ root ของ checkout หลัก (ไม่ commit) ยกเว้น super_admin ใช้ `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`

| อีเมล | role | สถาบัน (บทบาทในสถาบัน) | ใช้ทดสอบ |
|---|---|---|---|
| `SUPER_ADMIN_EMAIL` | super_admin | — | ทุกอย่างในโซนแอดมิน (บัญชีจริง ไม่ข้ามรหัสยืนยัน) |
| `platform1@certchain.test` | platform_admin | — | อนุมัติ / ไม่อนุมัติ / ระงับสถาบัน |
| `educator1@certchain.test` | institution_admin | มหาวิทยาลัยตัวอย่าง (owner) | จัดการสถาบัน, ออก/เพิกถอนใบรับรอง |
| `educator4@certchain.test` | institution_admin | มหาวิทยาลัยตัวอย่าง (admin) | แอดมินสถาบันที่ไม่ใช่เจ้าของ |
| `educator2@certchain.test` | educator | มหาวิทยาลัยตัวอย่าง (issuer) | ออกใบรับรอง |
| `educator3@certchain.test` | institution_admin | วิทยาลัยเทคนิคตัวอย่าง (owner, รออนุมัติ) | สถาบันที่ยังออกใบรับรองไม่ได้ |
| `learner1–3@certchain.test` | learner | มหาวิทยาลัยตัวอย่าง (member) | แฟ้มสะสมผลงาน, รับใบรับรอง |
| `learner4–5@certchain.test` | learner | — | ผู้เรียนที่ยังไม่อยู่ในสถาบัน |

## ย้ายบัญชีไปอีเมลจริง (เดโมบนเวที, D-036)
`pnpm -C apps/api demo:set-email <อีเมลเดิม> <อีเมลใหม่> --allow-remote` เปลี่ยนอีเมลทั้ง Auth (ยืนยันแล้ว) และ `profiles.email` โดยบทบาท สถาบัน และใบรับรองยังอยู่ ใช้ alias `+` ของ Gmail ได้ (เช่น `name+issuer@gmail.com`) บัญชีที่ย้ายแล้วไม่ได้ลงท้าย `@certchain.test` จึงไม่ข้ามรหัสยืนยันอีกต่อไป

## ข้ามรหัสยืนยันทางอีเมล
อีเมล `@certchain.test` รับรหัสไม่ได้ จึงมีทางลัดสำหรับบัญชีทดสอบเท่านั้น (D-032) — ต้องเปิด **ทั้งสองฝั่ง**
- API: ตั้ง `TEST_OTP_BYPASS` เป็น `true` (Vercel project `certchain-api` หรือ `.env` ตอนรัน `vercel dev`)
- เว็บ: ตั้ง `VITE_TEST_OTP_BYPASS` เป็น `true`

เปิดแล้ว: เข้าสู่ระบบด้วยรหัสผ่านแล้วเข้าโซนได้เลย และการยืนยันตัวตนอีกครั้งก่อนออก/เพิกถอนใบรับรองผ่านทันที ไม่มีกล่องให้กรอกรหัส

> ⚠️ ระหว่างเปิด บัญชีทดสอบเหลือแค่รหัสผ่านชั้นเดียว — ใครรู้ `SEED_DEV_PASSWORD` เข้า `platform1` ได้ ปิด `TEST_OTP_BYPASS` ก่อนส่งงาน/เดโมจริง
