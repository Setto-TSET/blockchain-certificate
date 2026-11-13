# ตารางตรวจด่านความปลอดภัย (W5 E2)

อ้างอิง: spec MVP §5 (`docs/superpowers/specs/2026-10-13-mvp-timeline-design.md`) + PROJECT_PLAN §13 Phase 5 · ตรวจเมื่อ 2026-10-22
✅ = มี test อัตโนมัติ/ตรวจบน prod แล้ว · ⚠️ = ผ่านบางส่วน/เป็นข้อจำกัด · ❌ = ยังไม่ผ่าน

## ด่านตามช่วงงาน (spec §5)

| ด่าน | สถานะ | หลักฐาน |
|---|---|---|
| issue/revoke เฉพาะ owner; issuer ต้องได้สิทธิ์; ไม่มีสิทธิ์ → revert | ✅ | `contracts/test/CertificateRegistry.test.ts` (`OwnableUnauthorizedAccount`, `IssuerNotApproved`) |
| hash ซ้ำออกไม่ได้ | ✅ | `CertificateRegistry.test.ts` (`HashExists`) |
| บนเชนเก็บแค่ `keccak256(uuid)` ของผู้รับ ไม่มีข้อมูลส่วนตัว | ✅ | struct `Certificate` (D-019, D-033); `registry.ts` `studentHashOf` |
| private key เข้ารหัส AES-256-GCM, IV ใหม่ทุกครั้ง | ✅ | `apps/api/src/lib/crypto.test.ts` |
| key/secret ไม่ออก log หรือ DB | ✅ | `apps/api/src/lib/scrub.test.ts` |
| `WALLET_ENC_KEY` อยู่ใน env ของ `certchain-api` เท่านั้น | ✅ | Vercel env (ตรวจ 2026-10-21); ไม่มีใน `certchain-web` |
| system wallet ถือ ETH น้อยที่สุด | ✅ | ~0.043 Sepolia ETH (`docs/contract.md`) |
| nonce จาก `reserve_nonce()` — ได้ null = error | ✅ | `apps/api/src/lib/chain.test.ts`; `0002_extensions.test.sql` (learner เรียกไม่ได้) |
| issue/revoke ต้อง reauth ≤ 5 นาที | ✅ | `apps/api/src/lib/auth.test.ts` (`reauth_required`) |
| ออกใบได้เฉพาะ `can_issue()` (สถาบัน approved) | ✅ | `supabase/tests/0003_security_hardening.test.sql` |
| ไม่รับ `status`/`role` จาก client (zod `.strict()`) | ✅ | `apps/api/src/routes.test.ts` — ทุก schema ปฏิเสธ `status`, `role`, `student_id` |
| อัปโหลด: magic bytes, ขนาด, ชนิดไฟล์, ชื่อใหม่เป็น uuid, path ขึ้นต้นด้วย uid | ✅ | `apps/api/src/lib/scan.test.ts` (magic bytes, .exe ปลอมเป็น .pdf), `upload.test.ts` (path `<uid>/<uuid>.<ext>`, โควตา); ขนาดสูงสุด 4 MB (D-027, ลิมิต body ของ Vercel) |
| bucket private + signed URL | ✅ | `0006_portfolio_private.test.sql`; `publicPortfolio.test.ts` (URL อายุ 10 นาที) |
| login ผิด > 5 ครั้ง / 15 นาที → 429 (นับฝั่ง server) | ✅ | `apps/api/src/lib/login.test.ts` |
| error ไม่บอกว่าอีเมลมีบัญชีหรือไม่ | ✅ | `login.test.ts` (รหัสผิด = ไม่มีบัญชี = `invalid_credentials`) |
| ไฟล์ที่ hash ไม่ตรงกับเชน ไม่ได้ตรา ✅ ไม่ว่าภาพจะเหมือนแค่ไหน (D-035) | ✅ | `apps/web/src/features/public/verify/verify-files.test.ts` (`decide`), `apps/web/e2e/verify-files.spec.ts` |
| ใบปลอมที่ก๊อป QR ของใบจริงไปแปะ (ชื่อคนละคน, แก้สระ 1 ตัว, แก้ชื่อกิจกรรม) → ไม่ตรงกับต้นฉบับ (D-035) | ✅ | `apps/web/e2e/verify-files.spec.ts`, `docs/experiments/verify-robustness.md` 8/8 |
| ต้นฉบับจาก IPFS ใช้เทียบได้เฉพาะเมื่อ SHA-256 ตรงกับเชน; ไฟล์ผู้ใช้ไม่ถูกส่งออกจากเบราว์เซอร์ (D-035) | ✅ | `verify-files.test.ts` (`fetchOriginal`), `verify-files.spec.ts` |
| ZIP bomb / ZIP เสีย / ZIP ซ้อน ถูกปฏิเสธในเบราว์เซอร์ (D-035) | ✅ | `verify-files.test.ts` (`intake`) |
| verify 30 req/นาที/IP + Turnstile | ✅ | `apps/api/src/lib/guards.test.ts`; CAPTCHA บังคับบน prod (ไม่มี token → `captcha_failed`, 2026-10-21) |
| `/p/:slug` ไม่เปิดอีเมล/ที่อยู่/ผลงานส่วนตัว | ✅ | `apps/api/src/lib/publicPortfolio.test.ts` ("never leaks…") |
| anon ไม่เห็น `owner_id`/`wallet_address` ของสถาบัน | ✅ | `0008_public_directory.test.sql`; ตรวจบน prod 2026-10-21 (`42501`) |
| Security headers: CSP, HSTS, X-Frame-Options | ✅ | `apps/web/vercel.json`; ตรวจบน prod ครบ 7 route ไม่มี CSP violation (PR #21) |
| secrets prod แยกจาก dev | ⚠️ | ตัดสินแล้วว่าไม่แยก (D-036, 2026-11-13): ใช้ Supabase project เดียวทั้ง dev/prod ด้วยเวลาและ free tier — ลบข้อมูลทดสอบก่อนเดโม, ปิด `TEST_OTP_BYPASS`; เขียนเป็นข้อจำกัดในบทที่ 5 |
| Supabase: รหัสผ่าน ≥ 8 + ตัวอักษรและตัวเลข, confirm email | ✅ | `supabase/config.toml` + Dashboard (`docs/setup-auth.md`); รหัสอ่อนถูกปฏิเสธจริง (`weak_password`, 2026-10-21) |
| leaked-password protection | ⚠️ | ฟีเจอร์ของ Supabase แผนเสียเงิน — เขียนเป็นข้อจำกัด |

## Security test (PROJECT_PLAN §13 Phase 5)

| กรณี | สถานะ | หลักฐาน |
|---|---|---|
| ผู้ใช้ A อ่านข้อมูล B ไม่ได้ (โปรไฟล์) | ✅ | `0001_init.test.sql` ("A sees only own profile") |
| ผู้ใช้ A อ่าน/แก้/ลบใบรับรองและผลงานของ B ไม่ได้ | ✅ | `supabase/tests/0009_cross_user_read.test.sql` |
| issuer เพิกถอนใบที่คนอื่นออกไม่ได้ | ✅ | `apps/api/src/lib/revoke.test.ts` (ตอบ 404 เหมือนไม่มีใบนั้น) |
| member ออกใบไม่ได้ | ✅ | `0003_security_hardening.test.sql` (`can_issue`) |
| platform_admin ตั้งตัวเองเป็น admin ไม่ได้ | ✅ | `0001_init.test.sql` ("staff cannot…") |
| รหัส OTP ผิด/หมดอายุ | ✅ | Supabase Auth ตรวจ; เว็บแปลงเป็น `otp_invalid` (`authService.test.ts`, `OtpForm.test.tsx`) |
| rate limit | ✅ | `login.test.ts`, `guards.test.ts` |
| เรียก API ที่ต้อง login โดยไม่มี JWT → 401 | ✅ | `apps/api/src/routes.test.ts` — ครบ 6 route + cron ไม่มี secret → 401; test ล้มถ้ามี route ใหม่ที่ไม่ได้จัดว่า protected/public |

## ข้อควรรู้ก่อนเดโม
- `TEST_OTP_BYPASS` เปิดอยู่บน prod (D-032) — ระหว่างนั้นบัญชี `@certchain.test` เหลือแค่รหัสผ่าน ต้องปิดก่อนเดโมจริง (D-036 ทาง A: ปิดและใช้อีเมลจริง ขั้นตอนใน `docs/demo-script.md` ข้อ ข-1)
- pgTAP (`supabase/tests`) รันใน CI job `db` เท่านั้น (เครื่อง dev ไม่มี Docker)
