# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-10-21` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** W4 ของ MVP — W4 D1 + directory (PR #16, #17) merge แล้ว; W4 D2 (ยืดข้อ 1–2) โค้ดเสร็จ รอ PR; ถัดไป W5
- **กำลังทำ:** W4 D2 (D-032): migration 0009 (ผูกใบเมื่อยืนยันอีเมล, จับคู่ผู้รับเฉพาะบัญชีที่ยืนยันแล้ว), `notify.ts` + อีเมล Resend เมื่อออก/เพิกถอน/อนุมัติ-ระงับสถาบัน — plan `docs/superpowers/plans/2026-10-21-w4-d2-notify-claim.md`
- **PR:** #4–#14, #16–#17 merge เข้า `main` แล้ว (ล่าสุด 2026-10-21)
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** `supabase db push` (0003–0009; โปรเจกต์จริงมีแค่ 0001–0002) → 👤 ตั้งค่า Auth ส่วนที่เพิ่มใน `docs/setup-auth.md` (CAPTCHA Turnstile + Rate Limits) → 👤 สร้าง Vercel project `certchain-api` + ตั้ง `VITE_API_URL` ใน `certchain-web` + `RESEND_API_KEY`/`EMAIL_FROM`/`APP_URL` ใน `certchain-api` (อีเมลแจ้งเตือน) → deploy contract บน Sepolia → `init-chain` → ตั้ง pg_cron ตาม `docs/api.md` → `pnpm -C apps/api demo:e2e --allow-remote` แล้วเติมตาราง gas + ลิงก์ Etherscan ใน `docs/contract.md`
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| Phase 1 Task 12 | ✅ link + push 0001–0002 + seed super_admin + ตั้งค่า Auth/SMTP/templates (2026-10-19); 👤 เหลือ CAPTCHA + Rate Limits ใน `docs/setup-auth.md` และทดสอบสมัครด้วยอีเมลจริง | 2026-10-13 |
| login ด้วยรหัสผ่านบน production ใช้ไม่ได้ | เว็บเรียก `/api/login` (D-024) แต่ยังไม่มี Vercel project `certchain-api` และ `VITE_API_URL` ว่าง → 405 | 2026-10-19 |
| `.env` ที่ root ของ checkout หลัก | 👤 กรอก 16 ค่า (สร้างไฟล์แล้ว, `WALLET_ENC_KEY`/`CRON_SECRET` สุ่มให้แล้ว) | 2026-10-15 |

## ✅ Phase ที่ผ่านแล้ว

| Phase | สถานะ | วันที่ | หมายเหตุ |
|---|---|---|---|
| 0 Scaffold | 🔄 | 2026-09-30 | |
| 1 DB + Auth | 🔄 | 2026-10-13 | Task 1–11 เสร็จ รอ Task 12 (👤) |
| 2 Contract | ⬜ | | |
| 3 Edge หลัก | ⬜ | | |
| 4 Edge เสริม | ⬜ | | |
| 5 FE บุคคล | ⬜ | | |
| 6 FE สถาบัน | ⬜ | | |
| 7 FE public+admin | ⬜ | | |
| 8 Notif+settings | ⬜ | | |
| 9 Testing | ⬜ | | |
| 9.5 Wallet paid (optional) | ⬜ | | |
| 10 Prod + เอกสาร | ⬜ | | |

(⬜ ยังไม่ทำ / 🔄 กำลังทำ / ✅ ผ่าน checkpoint แล้ว)

## 📦 ของจริงที่มีอยู่แล้ว (อย่าสร้างซ้ำ)

| ของ | ค่า/ตำแหน่ง |
|---|---|
| Supabase project (dev) | `pnynjlyxlzsauinsqiog` (ชื่อ `blockchain-certificate`, ap-southeast-1; link ไว้ที่ checkout หลัก) |
| Contract address (Sepolia) | `<0x...>` |
| System wallet address | `<0x...>` |
| Deployer address | `<0x...>` |
| Migrations ที่ push แล้ว | `0001_init`, `0002_extensions` (2026-10-19); ในโค้ดมีถึง `0009` |
| API routes ที่ deploy แล้ว | — |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| re-encode รูป (`sharp`), AV engine, รูปโปรไฟล์, ไฟล์ > 4 MB | ตัดขอบเขต MVP (D-027) | หลัง MVP — เขียนเป็นข้อจำกัดในบท 5 |
| ลงทะเบียน 4 ขั้น + หลักฐาน, ออกใบ 6 ขั้น + พรีวิว PDF, เพิกถอนหลายใบ | ตัดขอบเขต MVP (D-025) | หลัง MVP |
| ทดสอบ C2 end-to-end (ลงทะเบียน → อนุมัติ → ออกใบ + reauth → เพิกถอน) บน Supabase local + Hardhat | เครื่องนี้ไม่มี Docker | ตอนเปิด Docker / ต่อ Supabase จริง |
| อีเมลแจ้ง login จากอุปกรณ์ใหม่ (§11) | นอก MVP | หลัง MVP (ข้อมูลอยู่ใน `login_events` แล้ว) |
| ยังไม่ซ่อม nonce gap อัตโนมัติ | ใช้สคริปต์มือ `fill-nonce-gap` พอสำหรับ MVP | ถ้า gap เกิดซ้ำ ให้ตรวจจับใน reconcile |
| `update-recipient` (แก้อีเมลผู้รับของใบที่ยังไม่ถูกผูก) | พิมพ์อีเมลผิดให้เพิกถอนแล้วออกใหม่ (D-032) | หลัง MVP |
| อีเมลจาก `onboarding@resend.dev` ส่งได้เฉพาะเจ้าของบัญชี Resend | ยังไม่มีโดเมน | 👤 ยืนยันโดเมนใน Resend แล้วเปลี่ยน `EMAIL_FROM` |
| เรียก `create-wallet` หลังสมัคร | เลื่อนออกจาก MVP (D-022) | หลัง MVP |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-10-21` W4 D2: migration 0009 (`confirmed_profile_id`, trigger ผูกใบเมื่อยืนยันอีเมล, `cert_owner_status`), `notify.ts` + `mailer.ts` + `emails.ts` (ในแอป + อีเมล Resend) ต่อเข้า issue/retry/revoke/approve/reconcile, แก้ช่องโหว่จับคู่ผู้รับกับบัญชีที่ยังไม่ยืนยัน, D-032
- `2026-10-21` merge PR #16 (W4 D1 + vite 8.3.4); ย้ายจาก PR #15: migration 0008 (anon ไม่เห็น `owner_id`/`wallet_address`, `search_public_profiles`, drop `search_public`), หน้าแรก directory, `/search`, `/org/:id`, D-031
- `2026-10-20` W4 D1: migration 0007 `search_public`, API `public-portfolio`, หน้า `/verify` `/verify/:id` `/p/:slug` + ค้นหาหน้าแรก + แอดมินอนุมัติ/ไม่อนุมัติ/ระงับสถาบัน, แก้ `/verify/:id` ส่ง token Turnstile ว่าง, merge PR #12–#14, D-030
- `2026-10-19` ปรับหน้าแรกให้ทันสมัย + motion ด้วย animejs: `StatusSeal` (4 สถานะ, ประทับลง), การ์ดตัวอย่างการตรวจสอบแบบ interactive, ขั้นตอนการทำงาน, `animate-enter` ใน auth/โซน, ปุ่มมี hover/press, D-029
- `2026-10-19` Supabase จริง: link, push 0001–0002, seed super_admin, ตั้งค่า Auth + SMTP (Resend) + email templates; merge PR #4–#10 (แก้ test 0005 ที่อ้าง `status` กำกวม)
- `2026-10-18` deploy web preview (Vercel `certchain-web`), โหมดเดโม D-028 (เลือกบทบาทแทนเข้าสู่ระบบ, ข้อมูลตัวอย่าง, ปิดเองบน production)
- `2026-10-18` W3 C1: `upload-file` (สแกนในหน่วยความจำ, โควตา 50 MB), migration 0006 (portfolio private + storage policy เจ้าของ, size_bytes, slug CHECK), หน้า ข้อมูลส่วนตัว + ความเป็นส่วนตัว / อัปโหลดผลงาน / แฟ้มสะสมผลงาน, D-027
- `2026-10-17` W3 C2: `register-institution` (migration 0005, SQL transaction), หน้า สถาบันของฉัน / ลงทะเบียนสถาบัน / ข้อมูลสถาบัน / ออกใบรับรอง / ใบรับรองที่ออกแล้ว + เพิกถอน, `useReauth` modal, toast + `<Dialog>`, D-025–D-026
- `2026-10-17` Turnstile token ใน signUp / ส่งรหัสทางอีเมล / ส่งซ้ำ ผ่าน `lib/captcha` + `<CaptchaWidget />`
- `2026-10-16` W3 C3: `POST /api/login` (นับ login ผิด 5 ครั้ง/15 นาที ต่อ IP+อีเมล → 429, บันทึก `login_events`), migration 0004, widget Turnstile, D-024
- `2026-10-16` push W2 + เปิด PR #7 (stacked บน #6), สร้าง `.env` ที่ root, เริ่มแผน W3 C3
- `2026-10-14` แผน + โค้ด W2: สถาบัน/ออก/เพิกถอน/ตรวจสอบใบรับรองบนเชน, D-020–D-023, ใช้ pdfkit แทน pdf-lib (วรรณยุกต์ไทยซ้อนกัน), สคริปต์ `demo:e2e`
- `2026-10-13` spec MVP ถึง 16 พ.ย. (D-018) + แผน W1
- `2026-10-13` Security hardening (0003): ล็อกคอลัมน์สถาบัน, `can_issue` ต้อง approved, default privileges, gitleaks + audit gate + pre-commit, D-013–D-017
- `2026-10-13` Phase 1 Task 1–11: migration 0001/0002 + pgTAP, seed, auth (สมัคร 5 ขั้น, เข้าสู่ระบบ + รหัสยืนยัน 6 หลัก), guards, layout 3 โซน, D-010–D-012
- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
- `YYYY-MM-DD` เริ่มโปรเจกต์ — สร้างเอกสาร PROJECT_PLAN / WORKFLOW / CLAUDE / PROGRESS
