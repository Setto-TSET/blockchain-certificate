# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-10-21` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** W5 ของ MVP — W4 D1 + directory (#16, #17), W5 E1/E2/E4 + audit (#23–#25), W4 D2 (#26) merge แล้ว; ตรวจสอบไฟล์ที่ถูกแก้ (D-035) อยู่ใน PR ที่รอ merge
- **กำลังทำ:** ตรวจสอบไฟล์ที่ถูกแก้ (D-035): `/verify` รับ ZIP / PDF ที่บันทึกใหม่ / รูปถ่าย-สแกน / ลายเซ็นทับ ประมวลผลในเบราว์เซอร์ เทียบกับต้นฉบับจาก IPFS — plan `docs/superpowers/plans/2026-10-28-verify-modified-files.md`; ผลทดลอง `docs/experiments/verify-robustness.md`. ค้างจาก #26: 👤 ตั้ง `RESEND_API_KEY` + `EMAIL_FROM` บน Vercel `certchain-api`
- **PR:** #4–#14, #16–#18, #21, #23–#26 merge เข้า `main` แล้ว (ล่าสุด 2026-10-28)
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** W5 (Playwright E1, checklist ความปลอดภัย E2, demo script E4) → 👤 ยืนยัน Rate Limits 300/5 นาที + ทดสอบสมัครด้วยอีเมลจริง → ลบ "สถาบันทดสอบ e2e…" ก่อนเดโม → ปิด `TEST_OTP_BYPASS` ก่อนเดโมจริง
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| Phase 1 Task 12 | ✅ link + push 0001–0002 + seed super_admin + ตั้งค่า Auth/SMTP/templates (2026-10-19); ✅ CAPTCHA (2026-10-21); 👤 เหลือยืนยัน Rate Limits 300/5 นาที และทดสอบสมัครด้วยอีเมลจริง | 2026-10-13 |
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
| Contract address (Sepolia) | `0xFbcE5F3961356B84E637D0A84eCb5199181b25e2` (รุ่นที่ 2, D-033, 2026-10-21; owner = system wallet; ยังไม่ verify บน Etherscan) — รุ่นแรก `0xCDb8…9b80` เลิกใช้ |
| System wallet address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (Sepolia, 2026-10-21; ใบเดียวกับ deployer; key ใน `.env` + สำรองที่ `.env.wallet-backup`) |
| Deployer address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (ใบเดียวกับ system wallet — testnet เท่านั้น; ก่อนหน้านี้ key หาย 2 ใบ) |
| Migrations ที่ push แล้ว | `0001`–`0008` (ตรวจด้วย `supabase migration list --linked` 2026-10-21; 0003–0008 apply ผ่าน Supabase GitHub integration ตอน merge เข้า `main`) |
| API routes ที่ deploy แล้ว | ทุก route บน `https://certchain-api.vercel.app` (Vercel `certchain-api`, 2026-10-21); env: Supabase 3 ค่า, `CRON_SECRET`, `WALLET_ENC_KEY`, `APP_URL`, `TEST_OTP_BYPASS`; ยังไม่มีค่า chain/Pinata/Turnstile |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| re-encode รูป (`sharp`), AV engine, รูปโปรไฟล์, ไฟล์ > 4 MB | ตัดขอบเขต MVP (D-027) | หลัง MVP — เขียนเป็นข้อจำกัดในบท 5 |
| ลงทะเบียน 4 ขั้น + หลักฐาน, ออกใบ 6 ขั้น + พรีวิว PDF, เพิกถอนหลายใบ | ตัดขอบเขต MVP (D-025) | หลัง MVP |
| ทดสอบ C2 end-to-end (ลงทะเบียน → อนุมัติ → ออกใบ + reauth → เพิกถอน) บน Supabase local + Hardhat | เครื่องนี้ไม่มี Docker | ตอนเปิด Docker / ต่อ Supabase จริง |
| อีเมลแจ้ง login จากอุปกรณ์ใหม่ (§11) | นอก MVP | หลัง MVP (ข้อมูลอยู่ใน `login_events` แล้ว) |
| ยังไม่ซ่อม nonce gap อัตโนมัติ | ใช้สคริปต์มือ `fill-nonce-gap` พอสำหรับ MVP | ถ้า gap เกิดซ้ำ ให้ตรวจจับใน reconcile |
| `update-recipient` (แก้อีเมลผู้รับของใบที่ยังไม่ถูกผูก) | พิมพ์อีเมลผิดให้เพิกถอนแล้วออกใหม่ (D-034) | หลัง MVP |
| อีเมลจาก `onboarding@resend.dev` ส่งได้เฉพาะเจ้าของบัญชี Resend | ยังไม่มีโดเมน | 👤 ยืนยันโดเมนใน Resend แล้วเปลี่ยน `EMAIL_FROM` |
| เรียก `create-wallet` หลังสมัคร | เลื่อนออกจาก MVP (D-022) | หลัง MVP |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-10-28` D-035 ตรวจสอบไฟล์ที่ถูกแก้: API `{ doc_hashes, ids }` + `chain.doc_hash`, QR ระดับ H 120pt + quiet zone (ใบใหม่), เว็บ `features/public/verify/` (intake ZIP, hash, QR, pdf.js legacy, เทียบข้อความ+ภาพ, ระดับผล 4 แบบ ไม่มี ✅), demo original `public/demo/certificate.pdf`, Playwright 12 กรณี + การทดลอง 28 กรณี (ใบปลอม 8/8), merge #26 (W4 D2)
- `2026-10-27` W4 D2: migration 0009 (`confirmed_profile_id`, trigger ผูกใบเมื่อยืนยันอีเมล, `cert_owner_status`), `notify.ts` + `mailer.ts` + `emails.ts` (ในแอป + อีเมล Resend) ต่อเข้า issue/retry/revoke/approve/reconcile, แก้ช่องโหว่จับคู่ผู้รับกับบัญชีที่ยังไม่ยืนยัน, D-034
- `2026-10-22` แก้ผล `/impeccable audit` (P1+P2): line-height ไทย 1.65 ที่ token `text-*`, placeholder 6.85:1, skip link ทุกหน้า public (header ย้ายออกจาก `<main>`), ตารางเลื่อนด้วยคีย์บอร์ดได้ + caption/scope, มือถือพับเมนูรองเป็น "เมนูเพิ่มเติม", lazy-load หน้าสถาบัน/แอดมิน (entry 810 → 513 KB)
- `2026-10-22` W5 E1: Playwright `apps/web/e2e/core-flow.spec.ts` (ออกใบ → ผู้เรียนเห็น → verify ✅ → เพิกถอน → verify ❌ บนโหมดเดโม) + CI job `e2e`; E4: `docs/demo-script.md` (เตรียมงาน, สคริปต์ 10 นาที, แผนสำรอง)
- `2026-10-22` W5 E2: ตารางด่านความปลอดภัย `docs/security-tests.md`; test ใหม่ — ทุก API route ที่ต้อง login ตอบ 401 + schema ปฏิเสธ `status`/`role` (`routes.test.ts`), `scrub.test.ts`, pgTAP A อ่าน/แก้ใบรับรองและผลงานของ B ไม่ได้ (`0009_cross_user_read`)
- `2026-10-21` pg_cron + pg_net เปิดแล้ว, job `reconcile-txs` ทุก 2 นาที (secret ใน Vault) — API ตอบ 200; merge PR #21 (security headers) ตรวจบน prod ครบ 6 headers ทุก route ไม่มี CSP violation
- `2026-10-21` Turnstile: key ใน `.env` + Vercel ทั้งสอง project, widget ขึ้นบนเว็บ prod, เปิด CAPTCHA ใน Supabase แล้ว (login ไม่มี token → `captcha_failed`; login จริง + `test-otp` ยังใช้ได้); security headers ของเว็บ (CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP) — ทดสอบกับ build จริงแล้วไม่มี CSP violation
- `2026-10-21` D-033: เอา `ipfsCid` ออกจาก storage → issue 800,668 → 470,362 gas (−41%), deploy contract ใหม่ `0xFbcE…25e2`, ลบข้อมูล e2e รุ่นแรก, `demo:e2e` ผ่านอีกรอบ (revoke ต้องพึ่ง reconcile)
- `2026-10-21` หาสาเหตุ gas Sepolia สูง: slot ใหม่ ≈ 110,946 gas (hardhat 22,100) จาก hardfork ที่ใหม่กว่า `osaka`
- `2026-10-21` `PINATA_JWT` ใช้ได้ (สิทธิ์ `pinFileToIPFS` อย่างเดียว) + `demo:e2e` บน Sepolia ผ่านครบ approve → issue → verify ✅ → revoke → verify ❌; ตาราง gas จริงใน `docs/contract.md`
- `2026-10-21` ยืนยัน migration 0001–0008 บน Supabase จริงครบ (`search_public_profiles` ใช้ได้, `search_public` ถูก drop, anon อ่าน `owner_id` ไม่ได้)
- `2026-10-21` deploy `CertificateRegistry` บน Sepolia + `init-chain` (next_nonce 1), ส่งค่าเชนขึ้น Vercel `certchain-api` และ `VITE_CONTRACT_ADDRESS` ขึ้น `certchain-web`
- `2026-10-21` merge PR #18 → production ของ `certchain-api` / `certchain-web` build จาก `main` แล้ว
- `2026-10-21` deploy API ขึ้น Vercel `certchain-api` (tsconfig `module: CommonJS` เพราะ Vercel โหลดไฟล์ ESM ไม่ได้), เว็บชี้ `VITE_API_URL` แล้ว login บน production ใช้ได้
- `2026-10-21` บัญชีทดสอบทุก role บน Supabase จริง (`docs/test-accounts.md`) + `POST /api/test-otp` ข้ามรหัสยืนยันสำหรับ `@certchain.test` (D-032)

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
