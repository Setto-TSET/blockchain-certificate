# ผลการทดสอบ (THESIS_MAP Phase 9)

เก็บผลจริงจาก commit `44f79ae` (`main` หลัง #29) เมื่อ 2026-11-07 บนเครื่อง CI ของ session (Linux, Node 22) ทุกชุดรันซ้ำได้ด้วยคำสั่งในตาราง ใช้ประกอบบทที่ 4

ภาพกราฟสำหรับเล่มอยู่ใน `docs/diagrams/` (ไฟล์ `07`–`09`) สร้างด้วย `bash scripts/render-diagrams.sh docs/test-results.md 7`

## 1. สรุปทุกชุด

| ชุดทดสอบ | เครื่องมือ | จำนวน | ผ่าน | เวลา | คำสั่ง |
|---|---|---:|---:|---:|---|
| API (logic ของทุก route) | Vitest | 284 | 284 | 4.7 วินาที | `pnpm -C apps/api test` |
| เว็บ (component, service, logic ตรวจไฟล์) | Vitest + Testing Library (jsdom) | 142 | 142 | 14.7 วินาที | `pnpm -C apps/web test` |
| ฐานข้อมูล (schema, RLS, function) | pgTAP | 143 | 143 | < 1 วินาที | `pnpm db:test` |
| Smart contract | Hardhat + Chai | 32 | 32 | 0.7 วินาที | `pnpm -C contracts test` |
| End-to-end ในเบราว์เซอร์จริง | Playwright (Chromium) | 13 | 13 | 75 วินาที | `pnpm -C apps/web test:e2e` |
| **รวม** | | **614** | **614** | | |

ทุกชุดนี้รันใน CI ของทุก PR (`.github/workflows/ci.yml`: job `check`, `db`, `e2e`, `secrets`) และ PR merge ได้เมื่อทุก job ผ่านเท่านั้น

```mermaid
%% file: test-counts
xychart-beta
    title "จำนวน test case ที่ผ่าน แยกตามชุด"
    x-axis ["API", "เว็บ", "ฐานข้อมูล", "Contract", "E2E"]
    y-axis "จำนวน" 0 --> 300
    bar [284, 142, 143, 32, 13]
```

### Coverage ของ smart contract (`pnpm -C contracts coverage`)

| ไฟล์ | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| `CertificateRegistry.sol` | 100% | 98.08% | 100% | 100% |

## 2. รายละเอียดแต่ละชุด

### 2.1 API (`apps/api`, Vitest, 25 ไฟล์)

| ไฟล์ | test | ครอบคลุม |
|---|---:|---|
| `issue.test.ts` | 30 | ออกใบรับรอง: สิทธิ์, idempotency, render+hash, IPFS, ส่ง tx, `unclaimed`, retry, กู้จาก chain_txs |
| `institution.test.ts` | 25 | ลงทะเบียน, อนุมัติ/ไม่อนุมัติ/ระงับ สถาบัน + approveIssuer บนเชน |
| `chain.test.ts` | 24 | ส่ง tx, จอง nonce, gap fill, `chain_pending`, ไม่ส่ง error ดิบ |
| `auth.test.ts` | 22 | JWT, บทบาท, ยืนยันตัวตนภายใน 5 นาที, 2FA |
| `reconcile.test.ts` | 19 | cron ปิดงาน tx ที่ค้าง |
| `store.test.ts` | 16 | query ของ Supabase (service role) |
| `guards.test.ts` | 15 | rate limit, Turnstile, CORS |
| `notify.test.ts` | 15 | แจ้งเตือนในแอป + อีเมล ไม่ซ้ำ |
| `crypto.test.ts` | 14 | AES-256-GCM ของ private key |
| `revoke.test.ts` | 14 | เพิกถอน, สิทธิ์, ตอบ 404 เมื่อไม่มีสิทธิ์ |
| `verify.test.ts` | 12 | ตรวจสอบ: เชนก่อน DB, doc_hash, หมดอายุ, แบบชุด (D-035) |
| `publicPortfolio.test.ts` | 9 | แฟ้มที่แชร์ไม่เปิดข้อมูลส่วนตัว |
| `routes.test.ts` | 9 | ทุก route ที่ต้องเข้าสู่ระบบตอบ 401, schema ไม่รับ `status`/`role` |
| `handler.test.ts` | 8 | `withHandler`: error เป็นรหัสเท่านั้น |
| `registry.test.ts` | 8 | ABI, certUid, docHash |
| `emails.test.ts` | 7 | แม่แบบอีเมลภาษาไทย, escape |
| `scan.test.ts` | 7 | magic bytes, ไฟล์อันตรายปลอมนามสกุล |
| `login.test.ts` | 6 | ล็อกอินผิดเกิน 5 ครั้งใน 15 นาที → 429, ไม่บอกว่าอีเมลมีบัญชี |
| `render.test.ts` | 6 | PDF แม่แบบคงที่, deterministic |
| `testOtp.test.ts` | 4 | ทางลัดบัญชีทดสอบปิดอยู่ถ้าไม่ได้ตั้งค่า |
| `upload.test.ts` | 4 | path, โควตา |
| `mailer.test.ts` | 3 | Resend แบบ best-effort |
| `pinata.test.ts` | 3 | pin + error ไม่มีค่าลับ |
| `env.test.ts` | 2 | env ที่ขาด |
| `scrub.test.ts` | 2 | ลบ key/secret ออกจาก log |

### 2.2 เว็บ (`apps/web`, Vitest, 23 ไฟล์)

| กลุ่ม | ไฟล์ | test |
|---|---|---:|
| ตรวจสอบใบรับรอง | `verify.test.tsx`, `verify/verify-files.test.ts` | 30 |
| เข้าสู่ระบบ / สมัคร / รหัสยืนยัน | `LoginPage`, `LoginOtpPage`, `OtpForm`, `authService`, `session`, `guards`, `RegisterPage`, `register/validation` | 46 |
| เส้นทางและเมนู | `router.test.tsx` | 9 |
| แอดมิน | `admin.test.tsx` | 9 |
| CAPTCHA | `captcha.test.ts` | 8 |
| โซนบุคคล | `me.test.tsx` | 7 |
| สถาบัน | `institution.test.tsx`, `institution/validation.test.ts` | 8 |
| หน้าสาธารณะ | `public.test.tsx`, `portfolio.test.tsx` | 8 |
| component กลาง | `ui.test.tsx`, `Wizard.test.tsx` | 9 |
| ข้อความ / เดโม / แจ้งเตือน | `messages.test.ts`, `demo.test.ts`, `notify.test.ts` | 8 |

ตารางนี้เป็นผลของ commit ที่ระบุไว้ต้นไฟล์ หลังจากนั้น `admin.test.tsx` ถูกแทนด้วย `requests.test.ts`, `RequestsPage.test.tsx`, `lists.test.tsx`, `overview.test.tsx`, `files.test.tsx`, `logs.test.tsx` และ `system.test.tsx` ใน `features/admin` (D-085 ชุดที่ 4)

`messages.test.ts` ตรวจว่าข้อความที่ผู้ใช้เห็นไม่มีศัพท์ต้องห้ามตาม GLOSSARY (เช่น "เกียรติบัตร", "OTP", "hash", "token")

### 2.3 ฐานข้อมูล (pgTAP, 9 ไฟล์)

| ไฟล์ | test | ครอบคลุม |
|---|---:|---|
| `0001_init.test.sql` | 39 | ตาราง, RLS: ผู้ใช้ A เห็นแค่ของตัวเอง, เจ้าหน้าที่ตั้งตัวเองเป็นแอดมินไม่ได้ |
| `0002_extensions.test.sql` | 22 | function เสริม, `reserve_nonce` เรียกได้เฉพาะ service role |
| `0009_claim_certificates.test.sql` | 19 | ผูกใบเมื่อยืนยันอีเมล, บัญชีที่ยังไม่ยืนยันรับใบไม่ได้ |
| `0003_security_hardening.test.sql` | 15 | `can_issue`, member ออกใบไม่ได้ |
| `0008_public_directory.test.sql` | 15 | anon ไม่เห็น `owner_id`/`wallet_address`, ค้นหาเฉพาะแฟ้มสาธารณะ |
| `0005_register_institution.test.sql` | 11 | ลงทะเบียนสถาบันใน transaction เดียว |
| `0009_cross_user_read.test.sql` | 9 | ผู้ใช้ A อ่าน/แก้/ลบใบรับรองและผลงานของ B ไม่ได้ |
| `0006_portfolio_private.test.sql` | 8 | bucket private, เจ้าของเท่านั้น |
| `0004_login_events.test.sql` | 5 | บันทึกการเข้าสู่ระบบ |

### 2.4 Smart contract (Hardhat, 32 test case)

| กลุ่ม | test case |
|---|---|
| ownership (2) | ตั้ง owner จาก constructor ไม่ใช่ deployer · ปฏิเสธ owner เป็น address 0 |
| ownership transfer (3) | `renounceOwnership` revert เสมอ · โอนสองขั้น มีผลเมื่อ `acceptOwnership` · คนอื่น accept ไม่ได้ |
| issuers (3) | owner อนุมัติ/ยกเลิก พร้อม event · คนอื่น (รวม deployer) ทำไม่ได้ · ปฏิเสธ address 0 |
| issueCertificate (8) | บันทึก + event · certUid ซ้ำ revert · docHash ซ้ำ revert · issuer ไม่ได้รับอนุมัติ revert · ไม่ใช่ owner revert · CID ว่าง revert · studentIdHash เป็น 0 revert · certUid/docHash เป็น 0 revert |
| revokeCertificate (4) | เพิกถอน + event · เพิกถอนซ้ำ revert · ใบที่ไม่มี revert · ไม่ใช่ owner revert |
| verify / verifyByHash (4) | ไม่พบ = 0 · ใช้ได้ = 1 · เพิกถอนแล้ว = 2 · issuer ถูกยกเลิกสิทธิ์ = 2 |
| issueBatch (8) | 50 ใบใน tx เดียว · ทั้งก้อน revert ถ้ามี studentIdHash เป็น 0 · เกิน 50 ใบ · array ว่าง/ยาวไม่เท่ากัน (2) · docHash ซ้ำในก้อน · มีใบซ้ำในก้อน · issuer ไม่ได้รับอนุมัติหรือไม่ใช่ owner |

### 2.5 End-to-end (Playwright, Chromium, โหมดเดโม)

| spec | กรณี | ผล | เวลา (วินาที) |
|---|---|---|---:|
| `core-flow.spec.ts` | สถาบันออกใบ → ผู้เรียนเห็นในแฟ้ม → ตรวจสอบ ✅ → เพิกถอน → ตรวจสอบ ❌ | ผ่าน | 14.1 |
| `verify-files.spec.ts` | PDF ต้นฉบับ → ✅ | ผ่าน | 5.4 |
| | PDF ที่บันทึกใหม่ → เนื้อหาตรงกับต้นฉบับ | ผ่าน | 6.6 |
| | สแกนบันทึกเป็น PDF → ใกล้เคียงต้นฉบับ | ผ่าน | 6.4 |
| | JPEG คุณภาพ 30 → ใกล้เคียงต้นฉบับ | ผ่าน | 6.0 |
| | รูปย่อครึ่งหนึ่ง → ใกล้เคียงต้นฉบับ | ผ่าน | 6.0 |
| | รูปถ่ายเอียง 3° → ใกล้เคียงต้นฉบับ | ผ่าน | 6.0 |
| | มีลายเซ็นทับ → ใกล้เคียงต้นฉบับ | ผ่าน | 5.9 |
| | ใบปลอมที่ใช้ QR ของจริง (รูป) → ไม่ตรงกับต้นฉบับ | ผ่าน | 5.9 |
| | ใบปลอมที่ใช้ QR ของจริง (PDF) → ไม่ตรงกับต้นฉบับ | ผ่าน | 6.3 |
| | QR ถูกปิด → ไม่พบข้อมูล | ผ่าน | 3.5 |
| | ZIP ตรวจแยกทีละไฟล์ | ผ่าน | 7.9 |
| | ลายเซ็นถูกกรอบเป็นจุดที่ต่าง และไฟล์ไม่ถูกส่งออกจากเบราว์เซอร์ | ผ่าน | 6.0 |

`screenshots.spec.ts` และ `verify-experiment.spec.ts` ไม่รันใน CI (ใช้เก็บภาพและข้อมูลการทดลอง)

## 3. การทดลอง

### 3.1 ต้นทุน gas: ออกทีละใบ vs ออกเป็นชุด (THESIS_MAP การทดลองข้อ 2)

ที่มา: `docs/contract.md` (`pnpm -C contracts gas:batch`, hardhat network, CID จริงยาว 59 ตัวอักษร)

| N ใบ | `issueCertificate` × N | `issueBatch(N)` | ต่อใบ (เดี่ยว / ชุด) | ประหยัด |
|---:|---:|---:|---:|---:|
| 1 | 191,072 | 193,589 | 191,072 / 193,589 | −1.31% |
| 10 | 1,910,672 | 1,678,927 | 191,067 / 167,893 | 12.12% |
| 25 | 4,776,692 | 4,154,549 | 191,068 / 166,182 | 13.02% |
| 50 | 9,553,384 | 8,280,732 | 191,068 / 165,615 | 13.32% |

```mermaid
%% file: gas-per-certificate
xychart-beta
    title "gas ต่อใบ: ออกทีละใบ (แท่ง) เทียบกับออกเป็นชุด (เส้น)"
    x-axis "จำนวนใบต่อครั้ง" ["1", "10", "25", "50"]
    y-axis "gas ต่อใบ" 150000 --> 200000
    bar [191072, 191067, 191068, 191068]
    line [193589, 167893, 166182, 165615]
```

บน Sepolia จริง `issueCertificate` ใช้ 470,362 gas หลังเอา CID ออกจาก storage (D-033) ลดลงจาก 800,668 (−41%) ดูเหตุผลที่ Sepolia แพงกว่า hardhat ได้ใน `docs/contract.md`

### 3.2 การตรวจจับการปลอมแปลงและความทนทานของการตรวจสอบไฟล์ (THESIS_MAP การทดลองข้อ 3)

ที่มา: `docs/experiments/verify-robustness.md` (`RUN_EXPERIMENT=1 pnpm -C apps/web exec playwright test e2e/verify-experiment.spec.ts`) มีทั้งหมด 28 กรณี

| กลุ่ม | กรณี | ได้ผลตามคาด |
|---|---:|---:|
| ไฟล์ต้นฉบับ | 1 | 1 |
| บีบอัด JPEG คุณภาพ 90 → 5 | 5 | 5 |
| ย่อขนาด 75% → 15% | 5 | 3 (รูปกว้าง ≤ 439 px อ่าน QR ไม่ได้) |
| หมุนภาพ 1° → 180° | 6 | 5 (เอียง 10° ได้ "ไม่ตรงกับต้นฉบับ") |
| ลายเซ็นทับ | 5 | 5 |
| ใบปลอมที่ใช้ QR ของจริง (ชื่อคนละคน, แก้สระ 1 ตัว, แก้ชื่อกิจกรรม × PDF/รูป) | 6 | 6 |
| **รวม** | **28** | **25** |

```mermaid
%% file: verify-robustness
xychart-beta
    title "การตรวจสอบไฟล์ที่ถูกแก้: กรณีที่ได้ผลตามคาด"
    x-axis ["ต้นฉบับ", "JPEG", "ย่อขนาด", "หมุน", "ลายเซ็น", "ใบปลอม"]
    y-axis "จำนวนกรณี" 0 --> 6
    bar [1, 5, 5, 6, 5, 6]
    bar [1, 5, 3, 5, 5, 6]
```

ในกราฟ แท่งสีเทาคือจำนวนกรณีทั้งหมด แท่งสีฟ้าที่ซ้อนอยู่คือจำนวนที่ได้ผลตามคาด

**สรุปผล:**
- **ใบปลอมที่ก๊อป QR ของใบจริงถูกจับได้ 6/6** (ใบปลอม 3 แบบ แต่ละแบบทั้งรูปและ PDF) ไม่มีใบปลอมใบไหนได้ "ใกล้เคียงต้นฉบับ" หรือดีกว่า
  - ถ้านับรวมลายเซ็นทับฟิลด์สำคัญ 2 กรณี ซึ่งต้องได้ "ไม่ตรงกับต้นฉบับ" เช่นกัน จะได้ 8/8 ตรงกับบรรทัดสรุปใน `verify-robustness.md`
  - ไฟล์แท้ได้ค่า SSIM ของฟิลด์ต่ำสุดอย่างน้อย 0.61 ส่วนใบปลอมได้ไม่เกิน 0.46 จึงตั้งเกณฑ์ไว้ที่ 0.55
- **ตรา ✅ ให้เฉพาะไฟล์ที่ hash ตรงกับบนเชน:** ไฟล์ที่ถูกแก้แม้แต่ 1 ไบต์ จะไม่ได้ตรา ✅ เลย (`verify.test.ts`, `verify-files.test.ts`)
- **ข้อจำกัด:**
  - รูปกว้างน้อยกว่าประมาณ 600 px อ่าน QR ไม่ได้
  - รูปเอียงตั้งแต่ 10° ขึ้นไปจะได้ "ไม่ตรงกับต้นฉบับ"
  - ลายเซ็นทับฟิลด์สำคัญจะได้ "ไม่ตรงกับต้นฉบับ" เป็นการเลือกให้ปลอดภัยไว้ก่อน

### 3.3 เวลาตอบสนองของการตรวจสอบ (THESIS_MAP การทดลองข้อ 4)

**ตรวจจากไฟล์ในเบราว์เซอร์** (Chromium headless บนเครื่องทดสอบ, 28 กรณีของการทดลอง 3.2, รวมดึงต้นฉบับและ render PDF):

| | เฉลี่ย | มัธยฐาน | ต่ำสุด | สูงสุด |
|---|---:|---:|---:|---:|
| เวลาต่อไฟล์ (ms) | 4,001 | 4,210 | 975 | 4,796 |

ค่าต่ำสุดคือกรณีที่หาใบไม่เจอ ซึ่งไม่ต้องดึงต้นฉบับมาเทียบ

**ตรวจผ่าน API กับเชนและฐานข้อมูลจริง (100 ครั้ง):** ⏳ ยังไม่ได้วัด ต้องใช้ `.env` ของ prod ซึ่งอยู่ในเครื่องผู้ใช้เท่านั้น ให้รัน:

```
pnpm -C apps/api bench:verify <รหัสใบรับรองจริง> 100
```

script จะพิมพ์ตารางค่าเฉลี่ย, p50, p95, ต่ำสุด และสูงสุด ให้นำมาวางแทนบรรทัดนี้
- เวลาที่วัดคือ `verifyCertificate()` (อ่านเชน, อ่าน DB, เทียบ hash) ไม่รวม Turnstile และ HTTP ซึ่ง script ผ่านไม่ได้และขึ้นกับเครือข่ายของผู้ใช้

## 4. ด่านความปลอดภัย

ตารางเต็มพร้อมหลักฐานของแต่ละข้ออยู่ที่ `docs/security-tests.md` ผ่าน ✅ 32 ข้อ มี ⚠️ 2 ข้อที่เขียนเป็นข้อจำกัดไว้:
- secrets ของ prod ยังไม่แยกจาก dev เพราะใช้ Supabase project เดียวกัน
- leaked-password protection เป็นฟีเจอร์ของ Supabase แผนเสียเงิน

## 5. ยังไม่ได้ทำ

- **Lighthouse ของหน้าเว็บบน prod (THESIS_MAP Phase 9):** ต้องรันกับ URL prod
- **เวลาตอบสนองผ่าน API 100 ครั้ง (ข้อ 3.3):** รอผู้ใช้รัน `bench:verify`
- **การทดลองข้อ 1 เวลาแยกแต่ละขั้นของการออกใบ 30 ครั้ง:** ต้องออกใบจริงบน Sepolia ซึ่งใช้ ETH
