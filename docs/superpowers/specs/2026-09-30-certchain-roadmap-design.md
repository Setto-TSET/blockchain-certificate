# CertChain — Roadmap & Gap Analysis (Design Spec)

- วันที่: 2026-09-30
- สถานะ: อนุมัติแล้ว (ผ่าน brainstorming)
- แหล่งอ้างอิง: โครงร่างปริญญานิพนธ์ `12_03_69 final.docx`, เอกสารชุด `GLOSSARY/` (CLAUDE, PROJECT_PLAN, WORKFLOW, DESIGN_SYSTEM, GLOSSARY, THESIS_MAP, DECISIONS, PROGRESS, TROUBLESHOOTING), โค้ด prototype ใน repo

## 1. เป้าหมายของ spec นี้

ทำให้เอกสารแผน (`GLOSSARY/`), โครงร่างที่กรรมการอนุมัติ และโค้ดจริง ตรงกัน ก่อนเริ่มพัฒนา Phase 0 ขอบเขตของ spec นี้คือ **การตัดสินใจ + ปรับเอกสาร + Phase 0** เท่านั้น แต่ละ Phase ถัดไปจะมี implementation plan ของตัวเอง

## 2. การตัดสินใจที่ปิดแล้ว

| # | เรื่อง | เลือก | เหตุผล |
|---|---|---|---|
| D-001 | Backend | **Node.js + TypeScript** (`apps/api`) รันบน Vercel Functions | ตรงโครงร่าง (บทที่ 2 มี Node.js อยู่แล้ว) และฟรี |
| D-002 | Database/Auth/Storage | **Supabase (PostgreSQL)** แทน MySQL | ได้ Auth + OTP + Storage + RLS ฟรี, SQL มาตรฐาน; ย้ายออกได้ตาม PROJECT_PLAN §2.2 |
| D-003 | Scope | **เต็มตามแผน GLOSSARY** (Phase 0–10, 5 บทบาท) | ผู้ใช้เลือก |
| D-004 | ใครตรวจสอบใบรับรองได้ | **บุคคลทั่วไป ไม่ต้องสมัคร** | ตามโครงร่าง §5.2.4.1; §1 ของโครงร่างที่ว่า "เฉพาะพันธมิตร" ขัดกันเอง → อธิบายในเล่มว่าพันธมิตร = ผู้**ออก**ใบ ไม่ใช่ผู้ตรวจ |
| D-005 | วิธีออกใบรับรอง | **ระบบสร้าง PDF ฝัง QR เอง** (deterministic, PROJECT_PLAN §12.1, §15.5) | ถ้าสถาบันอัปโหลดภาพเอง จะฝัง QR ไม่ได้และ hash ไม่คงที่ |
| D-006 | zkEVM / ZKP / Dual-Blockchain (โครงร่าง §9) | **งานอนาคต** (PROJECT_PLAN §12.15) | เกินเวลาและทรัพยากร free tier; ระบุเหตุผลในบทที่ 5 |
| D-007 | ทางเปลี่ยนผ่านจาก prototype | **ทาง A:** monorepo ใหม่, ย้าย prototype JSX ไป `prototype/` เป็นต้นแบบหน้าตา | ตรงกติกา `CLAUDE.md` (TS strict, feature-based, services layer) ไม่สะสมหนี้ JSX |

คำถาม 9 ข้อใน PROJECT_PLAN §0 ใช้ค่า "แนะนำ" ทั้งหมด: รหัสผ่าน+OTP, Resend, custodial, มี `issueBatch`, ไม่เก็บ `expires_at` บนเชน, rate limit ด้วยตาราง Postgres, Vercel, Sepolia, magic bytes

## 3. สถาปัตยกรรม (แทน PROJECT_PLAN §3)

```
[Browser: React+TS] ──supabase-js──► Supabase Auth + อ่านข้อมูลผ่าน RLS + Storage
        │ mutation สำคัญทั้งหมด (Authorization: Bearer <JWT>)
        ▼
[apps/api: Node.js + TS บน Vercel Functions]
   ├─ middleware: ตรวจ JWT + role, zod, try/catch, ตอบ { error: code }, CORS
   ├─ lib: chain.ts (ethers v6), pinata.ts, crypto.ts (AES-256-GCM), pdf.ts, notify.ts
   ▼
Supabase Postgres (service role) · Pinata/IPFS · Sepolia CertificateRegistry.sol

Cron: Supabase pg_cron + pg_net → POST /api/cron/<job> พร้อม header X-Cron-Secret
```

- Edge Function ทุกตัวใน PROJECT_PLAN §7 → 1 route ใน `apps/api/src/routes/` ชื่อเดิม (เช่น `POST /api/issue-certificate`)
- Business logic เป็นฟังก์ชัน pure ใน `apps/api/src/logic/` แยกจาก HTTP layer เพื่อ unit test ได้
- ไม่ใช้ Vercel Cron (free tier รันได้วันละครั้ง) — ใช้ pg_cron ยิงเข้า API แทน
- งานยาว (batch issue) แบ่ง chunk ต่อ request และให้ cron `reconcile-txs` เก็บงานค้าง; เพดานเวลา function ต้องยืนยันใน Phase 0
- หลักแยกข้อมูลเหมือนเดิม: ข้อมูลทั่วไปใน Postgres/Storage, หลักฐาน (docHash, CID, issuer, revoked) บนเชน, ไฟล์ใบรับรองบน IPFS

## 4. โครงสร้าง repo

```
apps/web/        React 18 + TS + Vite (features/*, services/*, types/domain.ts)
apps/api/        Node.js + TS (routes/*, logic/*, lib/*), deploy เป็น Vercel Functions
contracts/       Hardhat + CertificateRegistry.sol
supabase/        migrations/, seed.sql, config.toml
prototype/       src/ JSX เดิม + standalone.html (อ้างอิงหน้าตา — ลบใน Phase 7)
docs/            Mermaid diagrams, api.md, contract.md, test-results.md, superpowers/
scripts/         demo-e2e.sh, seed, benchmark
CLAUDE.md, PROJECT_PLAN.md, WORKFLOW.md, DESIGN_SYSTEM.md, GLOSSARY.md,
THESIS_MAP.md, DECISIONS.md, PROGRESS.md, TROUBLESHOOTING.md, README.md   ← ย้ายจาก GLOSSARY/
pnpm-workspace.yaml, .env.example, .github/workflows/ci.yml
```

## 5. Gap Analysis — สิ่งที่ขาดและวิธีแก้

| # | สิ่งที่ขาด / ไม่ตรง | ผลกระทบ | วิธีแก้ | ทำใน |
|---|---|---|---|---|
| G1 | เอกสาร `GLOSSARY/` ไม่อยู่ใน repo → `CLAUDE.md` ไม่ถูกโหลดอัตโนมัติ | AI ไม่เห็นกติกาโปรเจกต์ทุก session | ย้ายทุกไฟล์ไป root ของ repo แล้ว commit | Phase 0 |
| G2 | `DECISIONS.md` ว่าง | ถามซ้ำ, เล่มบท 2–3 ไม่มีเหตุผลการเลือก | ลงคำตอบ 9 ข้อ + D-001–D-007 + Deviation Log | Phase 0 |
| G3 | แผนอ้าง Edge Functions/Deno ทั้งเล่ม | spec ไม่ตรงของจริง (ผิดกติกา WORKFLOW) | แก้ PROJECT_PLAN §2, §3, §4, §7, §9, §15.3, §15.6, §15.7; WORKFLOW Phase 0, 3, 4; CLAUDE.md (กติกาโค้ด + แผนที่เอกสาร); README (คำสั่งรัน) | Phase 0 |
| G4 | โครงร่างเขียน MySQL, บทที่ 2 มี MongoDB แต่ไม่มี PostgreSQL / Solidity / IPFS / Supabase | เล่มไม่ตรงระบบจริง กรรมการถาม | เพิ่มใน THESIS_MAP: แก้บทที่ 2 (ทฤษฎี), บทที่ 3 (สถาปัตยกรรม); บันทึก Deviation Log | Phase 0 (บันทึก), Phase 10 (เขียนเล่ม) |
| G5 | โครงร่าง §1 vs §5.2.4.1 ขัดกันเรื่องผู้ตรวจสอบ | ตอบกรรมการไม่ได้ | ใช้ D-004 + เพิ่มคำถามใน THESIS_MAP "แนวคำถามกรรมการ" | Phase 0 |
| G6 | รูปที่ 36 ในโครงร่างมีสถานะออนไลน์/ออฟไลน์ของผู้ใช้ แต่แผนไม่มี | หน้าจอจริงไม่ตรงเล่ม | เพิ่ม `profiles.last_seen_at` (อัปเดตเมื่อเรียก API, throttle 5 นาที) + นับ "ออนไลน์" = last_seen_at ภายใน 5 นาที ใน admin dashboard; เพิ่มใน PROJECT_PLAN §5, §8 | Phase 1 (schema), Phase 7 (UI) |
| G7 | เล่มใช้คำ "เกียรติบัตร", "Verified" | ไม่ตรง UI | เพิ่มใน THESIS_MAP: เล่มต้องใช้คำตาม GLOSSARY.md | Phase 10 |
| G8 | prototype เป็น JSX + mock data + state ก้อนเดียว | ใช้ต่อไม่ได้ตามกติกา | ย้ายไป `prototype/`; ใช้เป็นต้นแบบ layout/ข้อความตอนทำ Phase 5–7 | Phase 0 |
| G9 | โครงร่าง §5.2.1.2 สร้าง wallet ให้ผู้ใช้ทุกคน + เข้ารหัส key | มีในแผนแล้ว (§2.5, §15.12) | ไม่ต้องแก้ — ยืนยันว่า `create-wallet` เป็น route ใน `apps/api` | Phase 3 |
| G10 | ตารางแผนงานในโครงร่าง (ตารางที่ 6) ไม่มีวันที่สอบจริง | จัดลำดับความสำคัญไม่ได้ | เป้าแรกคือ demo ออกใบ→ตรวจสอบ→เพิกถอน บนเชนจริง (จบ Phase 3); ผู้ใช้แจ้งวันสอบเมื่อทราบแล้วบันทึกใน PROGRESS.md | ต่อเนื่อง |

## 6. ลำดับงาน

ใช้ Phase 0–10 ตาม WORKFLOW.md เดิม แก้เฉพาะดังนี้

**Phase 0 (ขยาย)**
1. ย้ายเอกสาร `GLOSSARY/*` → root ของ repo (G1)
2. ย้าย `src/`, `index.html`, `standalone.html`, `vite.config.js`, `package.json` เดิม → `prototype/` (G8)
3. บันทึก DECISIONS.md (G2), แก้เอกสารให้ตรง Node.js API (G3), เพิ่มรายการเล่มใน THESIS_MAP (G4, G5, G7)
4. Scaffold pnpm workspace: `apps/web`, `apps/api`, `contracts`, `supabase`
5. เชื่อม Vercel (web + api), ยืนยันเพดานเวลา function แล้วบันทึกใน DECISIONS.md
6. ✅ ผ่านเมื่อ: `pnpm -r build` ผ่าน, `GET /api/health` ตอบ 200 บน Vercel preview, เอกสารทั้งหมดไม่มีคำว่า Edge Function/Deno ในส่วนที่เป็นแผนปัจจุบัน

**Phase 3–4:** "Edge Functions" → "API routes ใน `apps/api`"; ทดสอบด้วย `pnpm -C apps/api dev` + curl แทน `supabase functions serve`

**Phase 3 checkpoint (สำคัญที่สุด):** `scripts/demo-e2e.sh` ยิงเข้า `apps/api` ครบวงจร ออกใบ → ตรวจสอบ (✅) → เพิกถอน → ตรวจสอบ (❌) บน Sepolia จริง

## 7. การจัดการ error

ตาม PROJECT_PLAN §8.1 เดิม (`messages.ts`, `notifyResult()`, ตอบ `{ error: code }` ไม่ส่ง error ดิบ) ต่างเพียง middleware กลางอยู่ที่ `apps/api/src/lib/handler.ts` แทน `supabase/functions/_shared/`

## 8. การทดสอบ

| ชั้น | เครื่องมือ | เกณฑ์ |
|---|---|---|
| Contract | Hardhat + solidity-coverage | coverage ≥ 90%, ตาราง gas |
| API logic | Vitest (ฟังก์ชัน pure) | ทุก route มี test กรณีสำเร็จ + ไม่มีสิทธิ์ + input ผิด |
| API integration | Vitest + Supabase local | JWT หาย → 401, role ผิด → 403 |
| RLS | SQL test ตาราง matrix | ทุกช่องตรงผลที่คาด |
| E2E | Playwright | flow หลักทุกบทบาท |
| การทดลองลงเล่ม | scripts ใน `scripts/` | 5 ข้อตาม THESIS_MAP บทที่ 4 |

## 9. นอกขอบเขต spec นี้

รายละเอียดโค้ดของ Phase 1–10 (แต่ละ Phase เขียน implementation plan แยก), การเขียนเล่มจริง, การย้ายหลังบ้านออกจาก Supabase
