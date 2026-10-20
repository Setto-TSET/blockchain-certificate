# DECISIONS.md — บันทึกการตัดสินใจ (CertChain)

> **Claude Code: อ่านก่อนถามอะไรที่อาจเคยตัดสินไปแล้ว — ห้ามถามซ้ำ**
> ทุกครั้งที่ตัดสินใจใหม่ หรือเบี่ยงจาก `PROJECT_PLAN.md` → เพิ่มแถวที่นี่ (ไม่ลบของเก่า ถ้าเปลี่ยนใจให้เพิ่มแถวใหม่แล้วมาร์คของเก่าว่า superseded)
> ไฟล์นี้ใช้เขียนบท "การออกแบบระบบ" ในเล่มได้โดยตรง เพราะมีเหตุผลกำกับทุกข้อ

## ชุดคำถามเริ่มต้น (PROJECT_PLAN.md §0)

| # | เรื่อง | เลือก | เหตุผล | วันที่ |
|---|---|---|---|---|
| 1 | โมเดล login | รหัสผ่าน + OTP (ทุก role) | ผู้ใช้คุ้นเคยกว่า passwordless | 2026-09-30 |
| 2 | ผู้ส่งอีเมล | Resend | free tier พอ, ตั้ง SMTP ใน Supabase ได้ | 2026-09-30 |
| 3 | Wallet model | custodial (system wallet ส่ง tx แทน) | ผู้ใช้ไม่ต้องมี MetaMask/ETH | 2026-09-30 |
| 4 | `issueBatch` ใน contract | มี | ใช้ทดลองเปรียบเทียบ gas ในบทที่ 4 | 2026-09-30 |
| 5 | เก็บ `expires_at` บนเชน | ไม่มี | DB + PDF พอ, ประหยัด gas | 2026-09-30 |
| 6 | Rate limit | ตาราง Postgres | ไม่เพิ่ม service | 2026-09-30 |
| 7 | Hosting | Vercel (web + api แยก 2 project) | ฟรี, รัน Node.js functions ได้ | 2026-09-30 |
| 8 | Chain | Sepolia | testnet หลักของ Ethereum, faucet หาได้ | 2026-09-30 |
| 9 | Virus scan | magic bytes ก่อน (ClamAV ภายหลัง) | ไม่ต้องมี server เพิ่ม | 2026-09-30 |

## การตัดสินใจระหว่างทาง

| # | วันที่ | เรื่อง | เลือกอะไร | ทางเลือกที่ไม่เอา + เหตุผล | กระทบเอกสารส่วนไหน |
|---|---|---|---|---|---|
| D-001 | 2026-09-30 | Backend | Node.js + TypeScript (`apps/api`) บน Vercel Functions | Supabase Edge Functions (Deno): ไม่ตรงโครงร่างที่เขียน Node.js; Node.js + MySQL ล้วน: ต้องทำ auth/OTP/storage เอง | PROJECT_PLAN §2–4, §7, §9; WORKFLOW Phase 3–4; เล่มบท 2–3 |
| D-002 | 2026-09-30 | Database | Supabase (PostgreSQL + Auth + Storage) | MySQL ตามโครงร่าง: ไม่มี Auth/RLS/Storage ในตัว | เล่มบท 2 (เพิ่ม PostgreSQL, ตัด MongoDB/MySQL) |
| D-003 | 2026-09-30 | Scope | เต็มตามแผน (Phase 0–10, 5 บทบาท) | เท่าโครงร่าง 3 บทบาท: ผู้ใช้เลือกเต็ม | WORKFLOW ทั้งหมด |
| D-004 | 2026-09-30 | ผู้ตรวจสอบใบรับรอง | บุคคลทั่วไป ไม่ต้องสมัคร (โครงร่าง §5.2.4.1) | เฉพาะพันธมิตร (โครงร่าง §1): ขัดกับ §5.2.4.1 — อธิบายในเล่มว่า "พันธมิตร" = ผู้ออกใบ (ยืนยันกับอาจารย์ที่ปรึกษา) | เล่มบท 1, 3 |
| D-005 | 2026-09-30 | วิธีออกใบรับรอง | ระบบสร้าง PDF ฝัง QR (deterministic) | สถาบันอัปโหลดภาพเอง: ฝัง QR ไม่ได้, hash ไม่คงที่ | PROJECT_PLAN §12.1, §15.5; เล่มบท 3 |
| D-006 | 2026-09-30 | zkEVM / ZKP / Dual-Blockchain (โครงร่าง §9) | งานอนาคต | ทำจริง: เกินเวลาและ free tier | PROJECT_PLAN §12.15; เล่มบท 5 |
| D-007 | 2026-09-30 | ทางเปลี่ยนผ่านจาก prototype | monorepo ใหม่, prototype ย้ายไป `prototype/` | ต่อยอด JSX: ผิดกติกา CLAUDE.md, ต้องรื้อภายหลัง | — |
| D-008 | 2026-09-30 | Cron | Supabase pg_cron + pg_net ยิง `/api/cron/*` พร้อม `X-Cron-Secret` | Vercel Cron: free tier วันละครั้ง | PROJECT_PLAN §12.3, WORKFLOW Phase 4 |
| D-010 | 2026-10-06 | สิทธิ์เขียนของไคลเอนต์ | ปิดเป็นค่าเริ่มต้น เปิดทีละคอลัมน์ด้วย `GRANT`; policy ของเจ้าหน้าที่เป็น select อย่างเดียว; signup รับบทบาทได้แค่ learner/educator; การเขียนสิทธิ์สูงทั้งหมดผ่าน API (service role) | ตาม §5 เดิม: ผู้ใช้แก้ `role`/`is_active` ตัวเองได้, ผู้ดูแลสถาบันอนุมัติสถาบันตัวเองได้, platform_admin เลื่อนตัวเองเป็น super_admin ได้, สมัครด้วย `role: super_admin` ได้ | PROJECT_PLAN §5 (หมายเหตุหัวข้อ), `docs/database.md`, เล่มบท 3 |
| D-011 | 2026-10-06 | สถานะ "ยืนยัน 2 ขั้นตอนแล้ว" | อ่านจาก claim `amr` ใน JWT ของ session (`otp` = ยืนยันด้วยรหัสแล้ว) | flag ใน sessionStorage (§15.8): หายเมื่อเปิดแท็บใหม่ ขัดเกณฑ์ผ่าน Phase 1 และ API ตรวจซ้ำไม่ได้ — **ข้อจำกัดที่ต้องเขียนในเล่ม:** รหัสทางอีเมลเป็น "ปัจจัยที่สอง" เฉพาะในฝั่ง UI; ผู้ที่เข้าถึงอีเมลได้ขอรหัสเข้าสู่ระบบได้โดยไม่ต้องใช้รหัสผ่าน จึงต้องบังคับยืนยันตัวตนซ้ำ (reauth) ก่อนทุกรายการสำคัญใน Phase 3 และเสนอ TOTP เป็นงานอนาคต | PROJECT_PLAN §10.1, §15.8; เล่มบท 3, 5 |
| D-012 | 2026-10-06 | ทดสอบ RLS | pgTAP (`supabase/tests/*.test.sql`) รันบน Supabase local และใน CI ทุก PR | `scripts/test-rls.ts` ยิงโปรเจกต์จริง: ต้องมี secret ใน CI และทิ้งข้อมูลขยะ | WORKFLOW 1.5 |
| D-013 | 2026-10-13 | ชื่อ/ที่อยู่/โลโก้สถาบัน | ไคลเอนต์แก้ได้แค่ `contact_email`, `website`; การแก้ `name`/`address`/`logo_url` ผ่าน API ที่รีเซ็ตสถานะเป็น pending | เปิด GRANT เดิม: ผู้ดูแลเปลี่ยนชื่อสถาบันที่อนุมัติแล้วเพื่อปลอมตัวได้ (หน้า verify แสดงชื่อสถาบัน) | `docs/database.md`, เล่มบท 3 |
| D-014 | 2026-10-13 | `can_issue()` | ต้องเป็นสมาชิกที่ออกใบได้ **และ** สถาบัน `approved` | เช็กแค่บทบาท: สถาบัน pending/suspended ยังออกใบได้ | `docs/database.md` |
| D-015 | 2026-10-13 | default privileges | วัตถุใหม่ใน `public` ไม่ให้สิทธิ์ anon/authenticated และถอน EXECUTE จาก PUBLIC เป็นค่าเริ่มต้น (global) | ถอนเฉพาะสิทธิ์เขียน: ตาราง/ฟังก์ชันใหม่เปิดอ่าน/เรียกได้โดยไม่ตั้งใจ | `docs/database.md` |
| D-016 | 2026-10-13 | CI: secret scan + audit gate | gitleaks ทุก PR + `scripts/audit-gate.mjs` (fail เมื่อมี high/critical นอก `contracts>`; Hardhat 2 toolchain แก้ไม่ได้ จึงรายงานอย่างเดียว) + grep ห้ามอ้าง service role ใน `apps/web` | ไม่มีด่านใน CI: secret/ช่องโหว่ dependency หลุดเข้า main ได้ | WORKFLOW (CI) |
| D-017 | 2026-10-13 | pre-commit hook | `.githooks/pre-commit` รัน gitleaks บน staged (ข้ามพร้อมเตือนถ้าไม่ได้ติดตั้ง), ตั้งผ่าน `prepare` | พึ่ง CI อย่างเดียว: secret ถูก push ไปแล้วจึงเจอ | — |
| D-018 | 2026-10-13 | Scope + เวลา | MVP เดโมบน prod ภายใน 16 พ.ย. 2569 ตาม `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` (ผู้ใช้คนเดียว ~100 ชม., เพื่อน = โบนัส, fullstack ทีละฟีเจอร์, template ใบรับรองตายตัว 1 แบบ) — แทน D-003 ช่วงก่อน 16 พ.ย. | ทำเต็ม Phase 0–10 ก่อน 16 พ.ย.: ~200 ชม. ไม่ทัน | WORKFLOW (ลำดับ/เวลา), PROGRESS |
| D-019 | 2026-10-13 | Contract | owner ตั้งผ่าน constructor = system wallet (deployer ≠ owner); `revokeCertificate(certUid)` ไม่เก็บเหตุผลบนเชน (เหตุผลอยู่ใน DB `certificates.revoke_reason`); ตรวจค่า 0 ทุกพารามิเตอร์; `issueBatch` ≤ 50; Ownable2Step + ปิด renounceOwnership (กันล็อก contract ถาวร); struct จัดให้ issuer/issuedAt/revoked อยู่ slot เดียว; studentIdHash = keccak256(uuid) ไม่มี salt → ใบของคนเดียวกันเชื่อมกันได้ถ้ารู้ uuid จึงห้ามเปิดเผย uuid ผู้ใช้สู่สาธารณะ; อนุมัติสถาบันซ้ำ = ใบเก่ากลับเป็นสถานะ 1 | เก็บ `revokeReason` string บนเชน (§6): ข้อความอิสระอาจมีข้อมูลส่วนบุคคล ลบไม่ได้ และเปลือง gas; owner = deployer แล้ว transfer: เพิ่ม tx และช่วงที่ owner ผิดตัว | PROJECT_PLAN §6, `docs/contract.md` |
| D-020 | 2026-10-14 | `studentIdHash` ของผู้รับที่ยังไม่มีบัญชี | `keccak256("unclaimed:" + certificates.id)`; ไม่อัปเดตบนเชนเมื่อรับใบ (claim อยู่ใน DB) | `keccak256(email)` ตาม §7: อีเมลเดาย้อนได้ด้วย dictionary = ข้อมูลส่วนบุคคลบนเชนที่ลบไม่ได้ | PROJECT_PLAN §7 ข้อ 7, `docs/contract.md`, เล่มบท 3 |
| D-021 | 2026-10-14 | reauth ก่อน issue/revoke/approve | ผู้ใช้กรอกรหัสทางอีเมลใหม่ (signInWithOtp + verifyOtp) → API ตรวจ `timestamp` ของ `amr` วิธี otp ใน JWT ≤ 5 นาที (`reauth_required` 403) | `reauthentication_confirmed_at` (§15.6): ไม่มี field นี้ใน Supabase Auth; ตาราง `reauth_at` + route `confirm-reauth`: เพิ่มตารางและ route โดยไม่จำเป็น | PROJECT_PLAN §10.1, §15.6; เล่มบท 3 |
| D-022 | 2026-10-14 | address ของสถาบันบนเชน | `approve-institution` สร้าง address สุ่ม (`Wallet.createRandom()`) เก็บแค่ address ทิ้งกุญแจ — โหมด custodial ใช้ address เป็นตัวระบุผู้ออกเท่านั้น ไม่เคยเซ็น; `create-wallet` ของผู้ใช้เลื่อนออกจาก MVP | เก็บกุญแจเข้ารหัสไว้: เป็นความลับที่ต้องดูแลโดยไม่มีใครใช้; ใช้ wallet ของเจ้าของสถาบัน: เปลี่ยนเจ้าของแล้ว address ผูกกับคนเดิม — โหมดเสียเงิน (§2.5) ค่อยเพิ่มที่เก็บกุญแจ | PROJECT_PLAN §2.5, §7 approve-institution / create-wallet |
| D-023 | 2026-10-14 | PDF renderer | `pdfkit` 0.20.2: วางวรรณยุกต์/สระไทยด้วย GPOS ของ fontkit; ตั้ง CreationDate/ModDate/Producer ตายตัวให้ได้ไบต์เดิมทุกครั้ง | `pdf-lib` (§15.5): วรรณยุกต์ที่ซ้อนบนสระบนหายหรือเว้นช่องผิดที่ (กิ่ง ที่ ปิ่น นี้ เพื่อ) แม้ปิด feature ccmp/liga/locl | PROJECT_PLAN §15.5, เล่มบท 3 |
| D-024 | 2026-10-16 | จำกัด login ผิด | เข้าสู่ระบบด้วยรหัสผ่านผ่าน `POST /api/login` (proxy): นับ `login_events` ที่ผิดต่อ IP + อีเมล ≥ 5 ใน 15 นาที → 429, บันทึกทุกครั้ง; ทางเรียก Supabase ตรงกันด้วย Turnstile CAPTCHA ของ Supabase Auth | ให้เว็บรายงานผลไป `log-login` เอง: ข้ามได้ด้วยการเรียก Supabase ตรง; Password Verification hook ของ Supabase: เฉพาะ plan เสียเงิน; CAPTCHA อย่างเดียว: ไม่มีตัวนับตาม spec | `docs/api.md`, `docs/setup-auth.md`, เล่มบท 3 (ความปลอดภัย) |
| D-025 | 2026-10-17 | ขอบเขตหน้าสถาบันใน MVP (W3 C2) | ลงทะเบียนสถาบัน 3 ขั้น (ไม่มีขั้นหลักฐาน); ออกใบรับรอง 4 ขั้น (ข้อมูลใบ → ผู้รับ → ตรวจทาน → ผล) โดยยืนยันตัวตนอีกครั้งด้วย modal ตอนกดออกใบ และพรีวิวเป็นข้อความสรุป; เพิกถอนทีละใบจากหน้าใบรับรองที่ออกแล้ว (เมนู "เพิกถอนใบรับรอง" พาไปหน้านั้น); ผลการออกใบแสดงในขั้นสุดท้ายของ wizard แทน modal | ทำครบตาม §8 (ลงทะเบียน 4 ขั้น, ออกใบ 6 ขั้น, เพิกถอนหลายใบ): ไม่ทันเดโม 16 พ.ย. — ทำต่อหลัง MVP | PROJECT_PLAN §8, เล่มบท 3 (UI) |
| D-026 | 2026-10-17 | Toast + `notifyResult()` | เขียนเอง (`lib/notify.ts` + `<Toaster />`) และ dialog ใช้ `<dialog>` ของเบราว์เซอร์ (`<Dialog />`, `<ResultDialog />`) | shadcn `useToast` (§15.14): ต้องติดตั้ง Radix + ตั้งค่า shadcn เพิ่ม ขณะที่ของที่ต้องใช้มีแค่คิวข้อความ ~40 บรรทัด; dialog ของเบราว์เซอร์มี focus trap / Esc / คืนโฟกัสให้อยู่แล้ว | PROJECT_PLAN §15.14, DESIGN_SYSTEM component กลาง |
| D-027 | 2026-10-18 | อัปโหลดผลงาน (W3 C1) | ไฟล์ ≤ 4 MB ผ่าน `upload-file` (เพดาน body ของ Vercel 4.5 MB); โควตา 50 MB/คน; ตรวจ นามสกุล + type ที่แจ้ง + magic bytes ต้องตรงกัน และ PDF ห้ามมี active content (สแกน bytes เอง); **ไม่ re-encode รูป / ไม่มี AV engine ใน MVP**; bucket `portfolio` เป็น private + storage policy ให้เจ้าของอ่าน/ลบโฟลเดอร์ตัวเอง (ไม่มี insert); ไม่มีรูปโปรไฟล์ (แสดงอักษรย่อ); `share_slug` สุ่ม 10 ตัว + CHECK ใน DB | 10 MB ตาม spec ด้วย signed upload URL: ไฟล์ถูกเขียนลง Storage ก่อนสแกน ขัด §12.13; re-encode รูปด้วย `sharp`: ไลบรารี native หนักบน Vercel — ทำหลัง MVP; โควตา 500 MB: Supabase free tier มีพื้นที่รวม 1 GB | PROJECT_PLAN §12.13, §15.13, spec §5, เล่มบท 3 (ความปลอดภัย) + บท 5 (ข้อจำกัด) |
| D-028 | 2026-10-18 | โหมดเดโม (ข้ามการเข้าสู่ระบบ) | `VITE_DEMO_MODE=true` ใน Preview: หน้าเข้าสู่ระบบให้เลือกบทบาทตัวอย่าง (นักเรียน / ผู้มีสิทธิ์ออกใบรับรอง / ผู้ดูแลสถาบัน / เจ้าหน้าที่ระบบ) แล้วทุก service ใช้ข้อมูลตัวอย่างในหน่วยความจำ (`lib/demo.ts`) ไม่เรียก API/Supabase/เชน; มีแถบ "โหมดเดโม" ทุกหน้า; **ล็อก 2 ชั้น**: ต้องตั้ง flag เป็น `true` ตรงตัว และปิดเสมอเมื่อ `VITE_VERCEL_ENV=production` | บัญชีทดสอบจริงบน Supabase: ยังไม่ได้ push migration / deploy API; ปิด auth guard ทั้งแอป: เสี่ยงหลุดไป production และหน้าไม่มีข้อมูลให้ดู — ฝั่ง server ไม่ได้เปลี่ยน ความปลอดภัยจริง (JWT, RLS) ยังเหมือนเดิม | PROGRESS (ลบออกได้หลังเดโมจริงพร้อม) |
| D-029 | 2026-10-19 | ระดับ motion ของ UI | ผ่อนกฎ §1: หน้า public + auth มี motion ที่ออกแบบไว้ได้ (หน้าแรก: หัวเรื่องโผล่จากหน้ากาก, การ์ดตัวอย่างการตรวจสอบที่คำนวณลายนิ้วมือไฟล์แล้วตราประทับลง + เลือกดูได้ 4 สถานะ, เส้นบรรทัดของขั้นตอนลากเข้าเมื่อเลื่อนถึง; การ์ด auth และเนื้อหาหลังเปลี่ยนหน้า fade+เลื่อนขึ้น 320ms) ใช้ `animejs` v4; หน้า dashboard/ฟอร์มยังเป็น transition สั้น 120–180ms; ทุกอันเคารพ `prefers-reduced-motion` | คงกฎเดิม (ตราประทับเป็น motion เดียว): ผู้ใช้ต้องการหน้าเว็บที่ทันสมัยและมี interactive แบบเว็บ portfolio; ผ่อนเฉพาะหน้าที่ต้องดึงดูด ไม่แตะหน้าที่ต้องทำงาน | DESIGN_SYSTEM §1 |

## การเบี่ยงจากแผน (Deviation Log)

| วันที่ | แผนเดิมว่า | ทำจริงว่า | เพราะอะไร | อัปเดต PROJECT_PLAN แล้ว? |
|---|---|---|---|---|
| 2026-09-30 | Backend = Supabase Edge Functions (Deno) | Node.js API บน Vercel (`apps/api`) | D-001 | ✅ ตารางแปลงคำ + ส่วนภาพรวม (Phase 0 Task 2); โค้ด §15 แปลงใน Phase 3 |
| 2026-09-30 | route อยู่ `apps/api/src/routes/` (spec §4) | entry อยู่ `apps/api/api/*.ts`, logic อยู่ `src/` | Vercel บังคับโฟลเดอร์ `api/` | ✅ |
| 2026-09-30 | Tailwind v3 + shadcn init ใน Phase 0 (§15.1) | Tailwind v4 (`@tailwindcss/vite`); shadcn init ใน Phase 5 | v4 เป็นเวอร์ชันปัจจุบัน; ยังไม่มี component | ✅ |
| 2026-09-30 | โครงร่าง: Node.js + MySQL, บทที่ 2 มี MongoDB | Node.js + PostgreSQL (Supabase) | D-001, D-002 | แก้เล่มใน Phase 10 (THESIS_MAP) |
| 2026-10-06 | helper ชื่อ `current_role()` (§5) | `my_role()` | `current_role` เป็นคำสงวนของ PostgreSQL สร้างฟังก์ชันชื่อนี้ไม่ได้ | ✅ หมายเหตุ §5 |
| 2026-10-06 | storage policy ให้เจ้าของอัปไฟล์เองได้ (§5) | ยังไม่มี policy บน `storage.objects`; อัปโหลดทุกชนิดผ่าน API | ต้องผ่านด่านสแกนไฟล์ §12.13 ก่อนเสมอ; ไฟล์ private ใช้ signed URL | ✅ หมายเหตุ §5 |
| 2026-10-06 | policy อ่านสาธารณะของ `profiles`/`portfolio_items` (§5) | ตัดออกชั่วคราว ทำ view + ฟังก์ชันค้นด้วย slug ใน Phase 7 | policy เดิมเปิดอีเมล/ที่อยู่ และผลงานของคนที่ตั้งเป็นส่วนตัว | ✅ หมายเหตุ §5 |
| 2026-10-06 | สิทธิ์เขียน `certificate_templates`, `institution_docs`, `system_config` จากไคลเอนต์ (§5) | ปิดไว้ก่อน เปิดใน Phase ที่สร้างหน้านั้น (6, 7) พร้อมเทสต์ | ไม่เปิดสิทธิ์ที่ยังไม่มีคนใช้ | ✅ หมายเหตุ §5 |
| 2026-10-06 | seed สร้าง `system_wallet_state` (WORKFLOW 1.3) | ย้ายไป Phase 2 หลัง deploy | ต้องอ่าน nonce จากเชน | ✅ WORKFLOW 1.3 |
| 2026-10-06 | frontend เรียก `create-wallet` (stub 501) หลังยืนยันอีเมล (WORKFLOW 1.4) | ยังไม่เรียก; Phase 3 ทำ route จริงแบบ idempotent แล้วเรียกตอนเข้าแดชบอร์ดครั้งแรก | stub ไม่มีประโยชน์ต่อผู้ใช้ | ✅ WORKFLOW 1.4 |
| 2026-10-06 | toast + `notifyResult()` (§15.14) | Phase 1 แจ้งผลด้วยกล่องข้อความในฟอร์ม (`FormError`) ซึ่งใช้ `messages.ts` เดียวกัน; toast ทำพร้อม shadcn ใน Phase 5 | Phase 1 มีแค่ฟอร์ม auth ซึ่งแสดงผลในหน้า | ✅ WORKFLOW 1.4 |
| 2026-10-13 | `OtpInput` ตามโค้ดใน plan Phase 1 Task 8 | เก็บรหัสล่าสุดใน `useRef` แล้วให้ handler อ่านจาก ref | `focus()` เรียก `onFocus` ก่อน React re-render ทำให้อ่านค่าเก่าแล้วดึงโฟกัสกลับช่องแรก กรอกได้ทีละหลักเดียว (test จับได้) | — (ไม่กระทบ PROJECT_PLAN) |
| 2026-10-13 | `revokeCertificate(certUid, reason)` + `revokeReason` ใน struct (§6) | `revokeCertificate(certUid)`; เหตุผลเก็บใน DB | D-019 | ✅ หมายเหตุ §6 |
