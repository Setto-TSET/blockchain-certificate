# CertChain — MVP ถึง 16 พ.ย. 2569: scope + ไทม์ไลน์ (Design Spec)

วันที่: 2026-10-13 · ต่อจาก `2026-09-30-certchain-roadmap-design.md` (สถาปัตยกรรม/Gap Analysis ยังใช้ตามนั้น)
spec นี้เปลี่ยนเฉพาะ **scope, ลำดับ, เวลา และวิธีทำงาน 2 คน** — Phase ใน `WORKFLOW.md` ยังเป็นแหล่งรายละเอียดงาน/เกณฑ์ผ่าน

---

## 1. สถานะจริง ณ 13 ต.ค. 2569 (main = `c8078b0` + PR #4)

| Phase | สถานะ | หมายเหตุ |
|---|---|---|
| 0 Scaffold | 🔄 | โค้ดครบ; ค้าง Task 8 👤 (บัญชี, Vercel 2 project, wallet + Sepolia ETH) |
| 1 DB + Auth + OTP | 🔄 | Task 1–11 เสร็จ (schema + RLS + pgTAP, register wizard 5 ขั้น, login รหัสผ่าน + รหัส 6 หลัก, guards); ค้าง Task 12 👤 (`supabase db push`, ตั้ง Auth ตาม `docs/setup-auth.md`, seed super_admin) |
| Security hardening | 👀 PR #4 | migration 0003 (ล็อกชื่อสถาบัน, `can_issue` ต้อง approved, default-deny), CI gitleaks + audit gate, pre-commit hook |
| 2–10 | ⬜ | |

Backend = Node.js API routes ใน `apps/api` บน Vercel (D-001) ไม่ใช่ Edge Functions

---

## 2. ข้อตัดสินใจ

| # | เรื่อง | ตัดสินใจ | เหตุผล |
|---|---|---|---|
| S-1 | เวลา | นับเวลาผู้ใช้คนเดียว ครึ่งเวลา 3–4 ชม./วัน, 6 วัน/สัปดาห์ ≈ **100 ชม.** (14 ต.ค.–16 พ.ย.) | ผู้ใช้กำหนด |
| S-2 | เป้าหมาย | **แกนหลักเดโมได้บน prod ภายใน 16 พ.ย. 2569** (จันทร์ = freeze); ส่วนเสริมทำต่อถึงกำหนดส่ง ธ.ค. | แผนเต็ม (D-003) ไม่ทัน |
| S-3 | Scope | MVP ตามหัวข้อ 3 — **แทนที่ D-003 (scope เต็ม) สำหรับช่วงก่อน 16 พ.ย.** | ผู้ใช้เลือก "ทำแกนหลักก่อน" |
| S-4 | คนที่สอง | เพื่อน (ถนัด frontend) ทำงานใน git แต่**ไม่นับเวลาเข้าแผน** — งานที่เพื่อนทำเสร็จ = เวลาเหลือไปดึงงานจากรายการ "ยืด" | ผู้ใช้ไม่แน่ใจเวลาของเพื่อน |
| S-5 | วิธีทำงาน | fullstack ทีละฟีเจอร์ (migration/RLS + API route + หน้าเว็บ ในงานเดียว); งานที่ติด 🅵 = เหมาะให้เพื่อนหยิบ | ผู้ใช้ขอ |
| S-6 | Template ใบรับรอง | template ตายตัว 1 แบบ (PDF + ฟอนต์ไทย + QR); ตัวแก้ลากวางหลัง 16 พ.ย. | หน้า templates ใหญ่ที่สุด |

บันทึกลง `DECISIONS.md` เป็น D-018 (S-1…S-6) เมื่อ spec นี้ผ่าน

---

## 3. Scope

**MVP (ภายใน 16 พ.ย.)**
- ของที่มีแล้ว: สมัคร / login รหัสผ่าน + รหัส 6 หลัก, guard ตาม role, schema + RLS
- Contract `CertificateRegistry` บน Sepolia (verified)
- ออกใบรับรองเดี่ยว: PDF (template ตายตัว + QR) → SHA-256 → IPFS → เชน; ปุ่ม "ลองอีกครั้ง" เมื่อ tx ล้มเหลว
- ตรวจสอบใบรับรอง public: อัปไฟล์ / ใส่รหัส / เปิดจาก QR → 4 สถานะ
- เพิกถอน (ต้องยืนยันตัวตนซ้ำ)
- แฟ้มสะสมผลงาน `/me` (โปรไฟล์, ความเป็นส่วนตัว, อัปโหลดผลงานผ่าน API + ตรวจ magic bytes, รายการเอกสาร) + หน้าสาธารณะ `/p/:slug` + ค้นหา
- สถาบันลงทะเบียน → แอดมินอนุมัติ / ปฏิเสธ
- บันทึก login + rate limit login
- ด่านความปลอดภัยหัวข้อ 5 ทุกข้อ, deploy prod, สคริปต์เดโม + วิดีโอสำรอง

**ยืด (ทำเมื่อมีเวลาเหลือ — เรียงตามลำดับ; ส่วนที่เหลือทำหลัง 16 พ.ย.)**
1. อีเมลแจ้งเตือน (ออกใบ / เพิกถอน / อนุมัติสถาบัน)
2. Claim flow (ผู้รับใบที่ยังไม่มีบัญชี) — MVP ออกให้คนที่มีบัญชีแล้วเท่านั้น
3. `reconcile-txs` แบบ cron (D-008) — MVP ใช้ปุ่มลองอีกครั้ง
4. หน้าแอดมิน users + เอกสารหลักฐานสถาบัน (§12.6)
5. การทดลองสำหรับเล่ม (gas เดี่ยว vs batch, เวลา issue/verify, ทดสอบปลอมแปลง)
6. Batch CSV · 7. ตัวแก้ template · 8. แจ้งเตือน realtime + settings ครบ · 9. log center · 10. TOTP / wallet เสียเงิน / ClamAV

---

## 4. Backlog + ไทม์ไลน์ (≈ 78 ชม. + buffer 22 ชม.)

👤 = ผู้ใช้ต้องทำเอง (บัญชี/คีย์) · 🅵 = เหมาะให้เพื่อน · ชั่วโมง = ผู้ใช้ + Claude Code

### W1 — 14–18 ต.ค. (~16 ชม.): ปิด Phase 0–1 + contract
| # | งาน | ชม. |
|---|---|---|
| A1 | 👤 Phase 0 Task 8: บัญชี 6 บริการ, Vercel 2 project, gen-wallets + Sepolia ETH | 2 |
| A2 | 👤 Phase 1 Task 12: `supabase db push` (0001–0003), ตั้ง Auth ตาม `docs/setup-auth.md`, seed super_admin | 2 |
| A3 | Phase 2: `CertificateRegistry.sol` (+ `issueBatch`) + test coverage ≥ 90% → deploy Sepolia → verify → seed `system_wallet_state` | 8 |
| A4 | `apps/api/src/lib`: chain (ethers v6 + nonce), pinata, crypto (AES-256-GCM), auth (JWT + role + reauth ≤ 5 นาที), rate limit | 4 |

✅ 18 ต.ค.: สมัครบนเว็บแล้วได้รหัสทางอีเมลจริง, contract verified บน Etherscan, `GET /api/health` บน Vercel ตอบ 200

### W2 — 19–25 ต.ค. (~20 ชม.): แกน chain (Phase 3 ส่วน MVP)
| # | งาน | ชม. |
|---|---|---|
| B1 | `create-wallet` (idempotent) | 2 |
| B2 | render PDF template ตายตัว (pdf-lib + Sarabun + QR → `/verify/:id`), deterministic (§15.5) | 5 |
| B3 | `issue-certificate` (reauth, hash ซ้ำ, IPFS, tx, `chain_txs`) + `retry-chain-tx` | 7 |
| B4 | `revoke-certificate` | 2 |
| B5 | `verify-certificate` (public, 30 req/นาที/IP, Turnstile) | 3 |
| B6 | `scripts/demo-e2e.sh` ออกใบ → ✅ → เพิกถอน → ❌ บน Sepolia | 1 |

✅ 25 ต.ค. (checkpoint สำคัญที่สุด): demo-e2e จบใน run เดียว

### W3 — 26 ต.ค.–1 พ.ย. (~19 ชม.): หน้าบุคคล + สถาบัน
| # | งาน | ชม. |
|---|---|---|
| C1 | Phase 5 MVP: `/me` โปรไฟล์ + ความเป็นส่วนตัว + `upload-file` route (magic bytes, ≤ 10 MB) + รายการเอกสาร 🅵 (UI) | 8 |
| C2 | Phase 6 MVP: `register-institution` + หน้า info, ออกใบเดี่ยว, รายการใบที่ออก, เพิกถอน + modal ยืนยันตัวตน 🅵 (UI) | 9 |
| C3 | `log-login` + rate limit login (นับจากฝั่ง server, key = IP + อีเมล) | 2 |

### W4 — 2–8 พ.ย. (~9 ชม. + ยืด): public + admin
| # | งาน | ชม. |
|---|---|---|
| D1 | Phase 7 MVP: `/verify` + `/verify/:id`, `/p/:slug` (view + function ค้นด้วย slug), ค้นหาหน้าแรก, แอดมิน requests / approve / reject 🅵 (UI) | 9 |
| D2 | ยืดข้อ 1–2 ถ้าเวลาเหลือ | — |

✅ 8 พ.ย.: flow หลักทำได้ครบบนเว็บทุก role

### W5 — 9–16 พ.ย. (~14 ชม.): ทดสอบ + prod
| # | งาน | ชม. |
|---|---|---|
| E1 | Playwright: สถาบันออกใบ → นักศึกษาเห็นในแฟ้ม → บุคคลทั่วไป verify → เพิกถอน → ❌ | 3 |
| E2 | ไล่ checklist ความปลอดภัย (หัวข้อ 5) + แก้ | 5 |
| E3 | Supabase prod + Vercel prod, secrets แยก dev/prod, security headers | 3 |
| E4 | `docs/demo-script.md`, ตุน ETH, ใบตัวอย่าง, วิดีโอสำรอง | 2 |
| E5 | PROGRESS / THESIS_MAP + ภาพหน้าจอทุก role | 1 |

✅ **16 พ.ย.**: เดโมจบบน URL prod, checklist ความปลอดภัยผ่าน, วิดีโอสำรองถ่ายแล้ว

### กติกา
- สัปดาห์ไหนช้าเกิน 2 วัน → ย้ายงานท้ายสุดของสัปดาห์นั้นไปรายการ "ยืด" — **ห้ามเลื่อน 16 พ.ย. และห้ามตัดด่านความปลอดภัย**
- buffer ~22 ชม. ใช้ก่อนกับงานที่ช้า แล้วค่อยใช้กับรายการ "ยืด"
- แต่ละสัปดาห์เขียน implementation plan แยก (`docs/superpowers/plans/`) ก่อนลงมือ

---

## 5. ด่านความปลอดภัย (ไม่ผ่าน = ไม่ merge)

**ทุก PR** (`.github/pull_request_template.md` + CI)
- ไม่มี `.env` / private key / secret — gitleaks ใน CI (D-016) + pre-commit hook (D-017); ติดตั้งในเครื่อง: `winget install --id Gitleaks.Gitleaks -e`
- API route ทุกตัวผ่าน `withHandler`: ตรวจ JWT + role, zod, ตอบ `{ error: code }` เท่านั้น, CORS เฉพาะ `APP_URL`
- ตาราง / view / function ใหม่: **ต้อง grant เองทุกครั้ง** (D-015 default-deny) + RLS + pgTAP ว่าผู้ใช้ A แตะข้อมูลผู้ใช้ B ไม่ได้
- อำนาจในสถาบันตรวจจาก `institution_members` / `can_issue()` เท่านั้น ไม่ใช่ `profiles.role`
- Frontend: ไม่มี `dangerouslySetInnerHTML`, ไม่เก็บ token เอง, ไม่อ้าง service role
- `pnpm audit:gate` ผ่าน

**เฉพาะช่วง**
| ช่วง | ด่าน |
|---|---|
| W1 contract | issue/revoke เฉพาะ owner/issuer ที่ได้สิทธิ์; hash ซ้ำไม่ได้; บนเชนเก็บแค่ `keccak256(uuid)`; test กรณีไม่มีสิทธิ์ → revert |
| W1–W2 กุญแจ | private key เข้ารหัส AES-256-GCM (IV ใหม่ทุกครั้ง), ไม่ออก client/log; `WALLET_ENC_KEY` อยู่ใน env ของ `certchain-api` เท่านั้น; system wallet ถือ ETH น้อยที่สุด; nonce จาก `reserve_nonce()` — null = error |
| W2 issue/revoke | reauth ≤ 5 นาที; `can_issue()` (ต้อง approved); ห้ามรับ `status`/`role` จาก client (zod `.strict()`) |
| W3 อัปโหลด | magic bytes (ไม่เชื่อ MIME), ≤ 10 MB, PDF/PNG/JPG, ชื่อไฟล์ใหม่เป็น uuid, path ขึ้นต้นด้วย uid เจ้าของ, bucket private + signed URL |
| W3–W4 auth/public | login ผิด > 5 ครั้ง / 15 นาที → 429 (นับฝั่ง server); verify 30 req/นาที/IP + Turnstile; ข้อความ error ไม่บอกว่าอีเมลมีบัญชีไหม; `/p/:slug` ไม่เปิดอีเมล/ที่อยู่/ผลงานส่วนตัว; ข้อมูลสถาบันที่ anon เห็นไม่มี `owner_id`/`wallet_address` |
| W5 ก่อน prod | Security test ใน PROJECT_PLAN §13 Phase 5 ครบ; security headers (CSP, HSTS, X-Frame-Options); secrets prod แยก dev; Supabase prod: รหัสผ่าน ≥ 8, confirm email, leaked-password protection |

**ข้ามโดยตั้งใจ (เขียนในเล่มเป็นข้อจำกัด):** ClamAV, TOTP, KMS/MPC, pentest ภายนอก

---

## 6. ทำงานร่วมกับเพื่อน

**เริ่มทุก session:**
1. `git fetch --all` → ดู commit / PR ใหม่ (`git log --oneline HEAD..origin/main`, `gh pr list`)
2. Review งานของเพื่อนตามหัวข้อ 5 (เน้น RLS / grants, API route, คำตาม GLOSSARY)
3. อัปเดต `PROGRESS.md` ว่าใครทำอะไรอยู่ แล้วเลือกงานถัดไปที่ยังไม่มีเจ้าของ

**Git:** 1 ฟีเจอร์ = 1 branch = 1 PR, ต้องมี review ก่อน merge, migration ใหม่ใช้เลขถัดไป (ชน → คน merge ทีหลังเปลี่ยนเลข), PR ค้างไม่เกิน 2 วัน, เพื่อนจองงานในตาราง PROGRESS ก่อนเริ่ม

---

## 7. งานถัดไป
1. 👤 A1–A2 (บัญชี + db push) — ทำได้ทันที
2. Claude: เขียน implementation plan ของ W1 (A3 contract + A4 lib)
