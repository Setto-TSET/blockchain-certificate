# CertChain — MVP Roadmap ถึง 16 พ.ย. 2569 (Design Spec)

วันที่: 2026-10-13 · สถานะ: รอผู้ใช้ review
อ้างอิง: `GLOSSARY/PROJECT_PLAN.md`, `GLOSSARY/WORKFLOW.md` (แผนเดิม — spec นี้ปรับ scope/ลำดับ/เวลา ส่วนรายละเอียดเทคนิคยังยึดแผนเดิม)

---

## 1. สถานะ ณ 13 ต.ค. 2569

**มีแล้ว**
- UI prototype (Vite + React 18, JavaScript, ~800 บรรทัด) คลิกผ่านได้ 3 role (นักศึกษา / สถาบัน / แอดมิน) — ข้อมูล mock ทั้งหมด (`src/lib/data.js`), QR ปลอม (`src/lib/qr.js`)
- เอกสารแผนครบชุดใน `D:\Blockchain Certificate\GLOSSARY\` (PROJECT_PLAN, WORKFLOW, DESIGN_SYSTEM, GLOSSARY, THESIS_MAP, PROGRESS, DECISIONS, TROUBLESHOOTING) — **ยังไม่อยู่ใน git**

**ยังไม่มี (Phase 0–10 ในแผนเดิม = ⬜ ทั้งหมด)**
- Supabase (schema, RLS, Auth/OTP), smart contract, Edge Functions, IPFS, hash, tx จริง, test, CI, deploy
- คำตอบ 9 ข้อของ §0 (`DECISIONS.md` ว่าง), `PROGRESS.md` ยังเป็น template

**ช่องว่างระหว่าง prototype กับแผน**
- prototype เป็น JS + class component เดียวถือ state ทั้งแอป + inline style — แผนกำหนด TS strict, React Router, TanStack Query, Tailwind/shadcn, `services/`
- ข้อความ UI ใช้ "เกียรติบัตร" — `GLOSSARY.md` บังคับ "ใบรับรอง"

**ความปลอดภัยที่พบตอนนี้**
- `npm audit`: 7 ช่องโหว่ (high 4, moderate 3) ใน dev dependencies (เช่น `source-map-js`) — แก้ด้วย `npm audit fix`
- ฟอร์ม auth ใน prototype ใส่ `value: 'password'` ไว้ล่วงหน้า (`src/App.jsx:84-87`) — ทิ้งไปพร้อม prototype
- ส่วนที่มีความเสี่ยงจริง (RLS, กุญแจ wallet, JWT/role, rate limit, สแกนไฟล์) ยังไม่ได้เขียน — กำหนดด่านไว้ในหัวข้อ 5

---

## 2. ข้อตัดสินใจใน brainstorm นี้

| # | เรื่อง | ตัดสินใจ | เหตุผล |
|---|---|---|---|
| B-1 | เวลาทำงาน | ผู้ใช้คนเดียว ครึ่งเวลา 3–4 ชม./วัน, 6 วัน/สัปดาห์ ≈ **100 ชม.** ถึง 16 พ.ย. | ผู้ใช้กำหนด |
| B-2 | เป้าหมาย | **แกนหลักเดโมได้บน prod ภายใน 16 พ.ย. 2569** (จันทร์ = วัน freeze); ส่วนเสริมทำต่อถึงกำหนดส่ง ธ.ค. | แผนเต็ม ≈ 200 ชม. ทำไม่ทันใน 100 ชม. |
| B-3 | Scope | ตัดแกนหลักให้บางพอดี 100 ชม. (หัวข้อ 3) | ผู้ใช้เลือก option A |
| B-4 | Prototype | สร้าง `apps/web` ใหม่เป็น React + TS ตามแผน; prototype ใช้เป็นแบบอ้างอิง UI (layout/สี/ข้อความ) เท่านั้น | โครง class component ขัดกับ router/async data — ต่อยอดต้องรื้ออยู่ดี |
| B-5 | 9 ข้อใน §0 | ใช้ค่า "แนะนำ" ทั้งหมด: รหัสผ่าน+OTP, Resend, custodial, มี `issueBatch`, ไม่เก็บ `expires_at` บนเชน, rate limit ใน Postgres, Vercel, Sepolia, magic bytes | ผู้ใช้ไม่ระบุ → ตามกติกา §0 |
| B-6 | คนที่สอง | มีเพื่อนถนัด frontend ช่วยทำ แต่**ไม่นับเวลาเข้าแผน** — งานของเพื่อนเป็นโบนัสที่ทำให้เสร็จเร็วขึ้น | ผู้ใช้ไม่แน่ใจเวลาของเพื่อน |
| B-7 | วิธีทำงาน | Fullstack ทีละฟีเจอร์ (DB/RLS + Edge Function + UI ในงานเดียว), backlog เดียวเรียงตามลำดับ, งาน frontend ติดป้าย 🅵 = เหมาะให้เพื่อนหยิบ | ผู้ใช้ขอ fullstack |
| B-8 | Template ใบรับรอง | ใช้ template ตายตัว 1 แบบ (pdf-lib + ฟอนต์ไทย + QR) — ตัวแก้แบบลากวางเลื่อนไปหลัง 16 พ.ย. | หน้า templates ใหญ่สุดในแผน (1.5 วัน+) |

ทั้งหมดนี้ต้องบันทึกลง `DECISIONS.md` (ตาราง §0 + Deviation Log) ในงาน M0-1

---

## 3. Scope

**อยู่ใน MVP (ภายใน 16 พ.ย.)**
- สมัคร / login รหัสผ่าน + OTP 6 หลักทางอีเมล, login 2 ขั้นบังคับสำหรับสถาบัน/แอดมิน, route guard ตาม role
- Schema + RLS ทุกตาราง, seed super_admin
- Contract `CertificateRegistry` บน Sepolia (verified บน Etherscan)
- ออกใบรับรองเดี่ยว: render PDF (template ตายตัว + QR) → SHA-256 → IPFS (Pinata) → บันทึกบนเชน
- ตรวจสอบใบรับรอง (public): อัปไฟล์หรือใส่รหัส / เปิดจาก QR → 4 สถานะ (ตรวจสอบแล้ว / ถูกเพิกถอน / หมดอายุ / ไม่พบข้อมูล)
- เพิกถอนใบรับรอง (ต้อง reauth)
- แฟ้มสะสมผลงาน `/me` + หน้าสาธารณะ `/p/:slug` + ค้นหาในหน้าแรก
- สถาบันสมัคร → แอดมินอนุมัติ (หน้า requests / institutions)
- ด่านความปลอดภัยทั้งหมดในหัวข้อ 5
- Deploy prod (Vercel + Supabase) + สคริปต์เดโม + วิดีโอสำรอง

**เลื่อนไปหลัง 16 พ.ย. (เรียงตามลำดับที่จะทำ)**
1. Claim flow (ผู้รับใบที่ยังไม่มีบัญชี) — MVP: ออกใบให้ผู้ที่มีบัญชีแล้วเท่านั้น
2. `reconcile-txs` แบบ cron — MVP: ปุ่ม "ลองอีกครั้ง" สำหรับ tx ที่ล้มเหลว
3. อีเมลแจ้งเตือนเหตุการณ์ (§11) — MVP: มีแค่อีเมล OTP ผ่าน SMTP
4. หน้าแอดมิน users, อัปเอกสารหลักฐานสถาบัน (§12.6) — MVP: แอดมินดูข้อมูลที่กรอกแล้วอนุมัติเอง
5. การทดลองสำหรับเล่ม: gas เดี่ยว vs batch, เวลา issue/verify แยกส่วน, ทดสอบปลอมแปลง 1 pixel
6. Batch CSV (`issue-batch` + UI)
7. ตัวแก้ template แบบลากวาง (react-konva)
8. แจ้งเตือน realtime + หน้า settings ครบ (logout ทุกอุปกรณ์, เปิด/ปิด 2FA)
9. Log center / export report (§12.14)
10. TOTP MFA, wallet โหมดเสียเงิน, ClamAV

**นอกขอบเขตถาวร:** ตาม `PROJECT_PLAN.md` §12.15

---

## 4. Backlog และไทม์ไลน์ (≈ 100 ชม.)

🅵 = งาน frontend ที่เพื่อนหยิบไปทำได้ (ถ้าเพื่อนหยิบ → ผู้ใช้ review แทนเขียนเอง → เวลาที่ประหยัดได้ไปดึงงานจากรายการ "เลื่อน" มาทำ)
ชั่วโมงคือค่าประมาณของผู้ใช้ + Claude Code; จบแต่ละ milestone ต้องผ่านเกณฑ์ ✅ ก่อนไปต่อ

### M0 — ฐานราก (13–18 ต.ค., ~20 ชม.)
| # | งาน | ชม. |
|---|---|---|
| M0-1 | ย้าย `GLOSSARY/` → `docs/plan/` ใน git, `npm audit fix`, กรอก `DECISIONS.md` (หัวข้อ 2), ปรับ `PROGRESS.md` เป็นตาราง backlog นี้ | 2 |
| M0-2 | เตรียมบัญชี: Supabase (dev), Alchemy, Pinata, Resend, Vercel, Cloudflare Turnstile, Etherscan API key, ขอ Sepolia ETH | 2 |
| M0-3 | Monorepo: `apps/web` (Vite + TS strict + Router + TanStack Query + Tailwind/shadcn + token จาก DESIGN_SYSTEM), `supabase/`, `contracts/`, `packages/shared/`, `.env.example`, CI โครง (lint, typecheck, gitleaks, `npm audit --audit-level=high`) 🅵 (ส่วน web) | 5 |
| M0-4 | Migration 0001: schema (§5 ตัดเฉพาะตารางที่ MVP ใช้) + RLS ทุกตาราง + trigger สร้าง profiles + `prevent_role_change` + seed super_admin + test RLS | 8 |
| M0-5 | `docs/api.md` + zod schema กลางใน `packages/shared/` + catalog error code ↔ `messages.ts` | 3 |

✅ M0: repo รันได้, CI เขียว, test RLS ผ่าน, API contract ตกลงแล้ว

### M1 — Contract + Auth (19–25 ต.ค., ~20 ชม.)
| # | งาน | ชม. |
|---|---|---|
| M1-1 | `CertificateRegistry.sol` (+ `issueBatch`) + test coverage ≥ 90% → deploy Sepolia → verify Etherscan → บันทึก address | 8 |
| M1-2 | Edge `_shared/`: auth (JWT + role), zod, CORS, error mapping, chain (ethers v6 + nonce), pinata, crypto (AES-256-GCM), rate limit | 5 |
| M1-3 | ตั้งค่า Supabase Auth (confirm email, OTP template `{{ .Token }}`, SMTP Resend) + หน้าเว็บ register / verify-email / login 2 ขั้น / guard / layout + sidebar 🅵 | 7 |

✅ M1: สมัครแล้วได้ OTP จริงทางอีเมล, login 2 ขั้นทำงาน, contract verified บน Etherscan

### M2 — แกน chain (26 ต.ค.–1 พ.ย., ~22 ชม.)
| # | งาน | ชม. |
|---|---|---|
| M2-1 | `create-wallet` (idempotent, key เข้ารหัส AES-256-GCM) | 2 |
| M2-2 | `render-certificate`: template ตายตัว, pdf-lib + ฟอนต์ไทย embed (`subset:false`), QR ชี้ `/verify/:id`, deterministic (§15.5) | 5 |
| M2-3 | `issue-certificate`: reauth ≤ 5 นาที, ตรวจ hash ซ้ำ, upload IPFS, ส่ง tx, บันทึก `chain_txs`, endpoint "ลองอีกครั้ง" | 7 |
| M2-4 | `revoke-certificate` (reauth, เฉพาะ issuer ของสถาบันนั้น) | 2 |
| M2-5 | `verify-certificate` (public, rate limit 30/นาที/IP, Turnstile) | 3 |
| M2-6 | `scripts/demo-e2e.sh`: ออกใบ → ตรวจสอบ → เพิกถอน → ตรวจสอบอีกครั้ง ผ่าน CLI | 1 |
| — | buffer | 2 |

✅ M2: `demo-e2e.sh` จบใน run เดียว, tx เห็นบน Etherscan, ไฟล์เปิดได้จาก IPFS gateway

### M3 — หน้าเว็บตาม role (2–8 พ.ย., ~23 ชม.)
| # | งาน | ชม. |
|---|---|---|
| M3-1 | `register-institution` + `approve-institution` + หน้าแอดมิน requests / institutions 🅵 (ส่วน UI) | 5 |
| M3-2 | หน้าสถาบัน: ออกใบเดี่ยว, รายการใบที่ออก, เพิกถอน + modal reauth 🅵 | 6 |
| M3-3 | หน้า `/verify` (2 tab อัปไฟล์ / ใส่รหัส, 4 สถานะ + ลิงก์ tx/IPFS) + `/verify/:id` 🅵 | 3 |
| M3-4 | `/me`: โปรไฟล์, ความเป็นส่วนตัว, อัปโหลดผลงาน (ตรวจ magic bytes), รายการเอกสาร, `/p/:slug`, ค้นหาในหน้าแรก (pg_trgm) 🅵 | 7 |
| M3-5 | `log-login` + rate limit login (> 5 ครั้งผิด / 15 นาที → 429) | 2 |

✅ M3: flow หลักทำได้ครบบนเว็บทุก role, ข้อความ UI ตรง GLOSSARY

### M4 — Hardening + Prod (9–16 พ.ย., ~16 ชม.)
| # | งาน | ชม. |
|---|---|---|
| M4-1 | Playwright e2e: สถาบันออกใบ → นักศึกษาเห็นในแฟ้ม → บุคคลทั่วไป verify → เพิกถอน → verify เป็น ❌ | 3 |
| M4-2 | ไล่ checklist ความปลอดภัย (หัวข้อ 5) ทั้งหมด + แก้ที่พบ | 5 |
| M4-3 | Supabase prod + secrets แยกจาก dev, Vercel prod + security headers, keepalive workflow | 3 |
| M4-4 | `docs/demo-script.md`, ตุน Sepolia ETH, ออกใบตัวอย่างล่วงหน้า, ถ่ายวิดีโอเดโมสำรอง | 2 |
| M4-5 | อัปเดต PROGRESS / THESIS_MAP, เก็บภาพหน้าจอทุก role | 1 |
| — | buffer | 2 |

✅ M4 (**16 พ.ย.**): เดโมจบบน URL prod โดยไม่แตะ localhost, checklist ความปลอดภัยผ่านทุกข้อ, วิดีโอสำรองถ่ายแล้ว

### กติกากันความเสี่ยง
- milestone ไหนช้าเกิน 2 วัน → ย้ายงานท้ายสุดของ milestone นั้นไปรายการ "เลื่อน" — **ห้ามเลื่อนวัน freeze 16 พ.ย.** และห้ามตัดด่านความปลอดภัย
- ติดปัญหาเดียวเกินครึ่งวัน → หยุด สรุปสิ่งที่ลอง เสนอทางเลือก (ตาม WORKFLOW)
- Supabase free tier หลับหลังไม่มี activity 7 วัน → keepalive (M4-3) และเช็กก่อนวันเดโม

---

## 5. ด่านความปลอดภัย (Security Gates)

ไม่ผ่านด่าน = ไม่ merge

### ทุก PR (checklist ใน PR template)
- ห้าม commit `.env` / private key / secret — `gitleaks` ใน CI + pre-commit hook
- Edge Function ทุกตัว: ตรวจ JWT + role, zod validate input, try/catch, ตอบ `{ error: code }` เท่านั้น (ห้ามส่ง error ดิบ/stack trace), CORS เฉพาะโดเมนแอป (ห้าม `*`)
- ตารางใหม่ต้องเปิด RLS + มี test ว่าผู้ใช้ A อ่าน/แก้ข้อมูลผู้ใช้ B ไม่ได้
- Frontend: ห้าม `dangerouslySetInnerHTML`, ห้ามเก็บ token/secret เองใน localStorage (ให้ Supabase client จัดการ), component ห้ามเรียก supabase ตรง (ผ่าน `services/`)
- `npm audit` ไม่มี high/critical

### ด่านเฉพาะ
| ช่วง | ด่าน |
|---|---|
| M0 ฐาน | `wallets`, `login_events` ไม่มี policy ให้ client; ผู้ใช้แก้ `profiles.role` ตัวเองไม่ได้; `service_role` key อยู่ฝั่ง server เท่านั้น ไม่มีใน `apps/web` |
| M1 contract | issue/revoke เรียกได้เฉพาะ owner/issuer ที่ได้สิทธิ์; ห้าม hash ซ้ำ; emit event ครบ; บนเชนเก็บเฉพาะ `keccak256(uuid)` ไม่มีข้อมูลส่วนบุคคล; test กรณีผู้ไม่มีสิทธิ์ → revert |
| M2 ออกใบ | private key เข้ารหัส AES-256-GCM (IV สุ่มใหม่ทุกครั้ง) ไม่ออก client/log; system wallet ถือ ETH น้อยที่สุด; reauth ≤ 5 นาทีก่อน issue/revoke; nonce จัดการไม่ชน |
| M3 อัปโหลด | ตรวจ magic bytes (ไม่เชื่อ MIME จาก client), ≤ 10 MB, PDF/PNG/JPG เท่านั้น, ตั้งชื่อไฟล์ใหม่เป็น uuid, bucket private + signed URL |
| M3 Auth | login ผิด > 5 ครั้ง / 15 นาที → 429; verify 30 req/นาที/IP; Turnstile ที่ register + verify; OTP หมดอายุ 600 วิ; ข้อความ error login/register ไม่บอกว่าอีเมลมีบัญชีหรือไม่ |
| M4 ก่อน prod | ครบทุกข้อของ Security test ใน `PROJECT_PLAN.md` §13 Phase 5 (RLS, ไม่มี JWT → 401, OTP ผิด/หมดอายุ, issuer เพิกถอนใบสถาบันอื่นไม่ได้, platform_admin สร้าง admin ไม่ได้); security headers ใน Vercel (CSP, HSTS, X-Frame-Options, Referrer-Policy); secrets prod แยกจาก dev |

### ข้ามโดยตั้งใจ (บันทึกในเล่มเป็นข้อจำกัด)
ClamAV, TOTP MFA, Cloud KMS/MPC สำหรับกุญแจ, penetration test ภายนอก

---

## 6. การทำงานร่วมกับเพื่อน

### ขั้นตอนเริ่มทุก session (บังคับ)
1. `git fetch --all` → ดู commit / PR ใหม่ของเพื่อนตั้งแต่ session ก่อน
2. Review โค้ดของเพื่อนตาม checklist หัวข้อ 5 — เน้น RLS, Edge Function, การเรียก `services/`, คำตาม GLOSSARY
3. อัปเดต `PROGRESS.md`: งานไหนเพื่อนทำเสร็จ / กำลังทำ (กันทำซ้ำ)
4. เลือกงานถัดไปจาก backlog ที่ยังไม่มีเจ้าของ

### Git workflow
- `main` deploy ได้เสมอ; branch protection: CI ผ่าน + review 1 คน (ผู้ใช้ review งานเพื่อน; งานผู้ใช้ review ด้วย Claude Code + เพื่อนถ้าว่าง)
- branch `feat/<ฟีเจอร์>` / `fix/...`, Conventional Commits ภาษาอังกฤษ
- เพื่อนจองงานโดยใส่ชื่อในคอลัมน์ "เจ้าของ" ของ `PROGRESS.md` ก่อนเริ่ม
- migration ตั้งชื่อด้วย timestamp; ชนกัน → คน merge ทีหลัง rebase
- PR เปิดค้างไม่เกิน 2 วัน; งานใหญ่แตกหลาย PR
- เปลี่ยน API contract (`docs/api.md`, `packages/shared/`) ผ่าน PR ที่อีกฝ่าย approve เท่านั้น

### เอกสารติดตาม (`docs/plan/` หลังย้าย)
- `PROGRESS.md` — ตาราง backlog หัวข้อ 4 + คอลัมน์ เจ้าของ / สถานะ / PR
- `DECISIONS.md` — B-1…B-8 + 9 ข้อ §0
- `WORKFLOW.md` — เพิ่มหมายเหตุบนสุด: ไทม์ไลน์ยึด spec นี้, Phase เดิมยังใช้อ้างอิงรายละเอียดงาน

---

## 7. งานถัดไป
หลังผู้ใช้ approve spec → เขียน implementation plan สำหรับ **M0** (ฐานราก) แบบลงมือได้ทันที; milestone ถัดไปเขียนแผนเมื่อถึงคิว
