# Phase 0 — Bootstrap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ย้ายเอกสารแผนเข้า repo ให้ตรงกับการตัดสินใจใหม่ (Node.js API + Supabase Postgres), เก็บ prototype ไว้เป็นต้นแบบ และ scaffold monorepo (`apps/web`, `apps/api`, `contracts`, `supabase`) ที่ build/test ได้และ deploy `GET /api/health` บน Vercel ได้

**Architecture:** pnpm workspace. `apps/web` = React+TS (Vite) deploy เป็น Vercel project หนึ่ง; `apps/api` = Node.js+TS Web-standard handlers ใน `api/*.ts` deploy เป็น Vercel project อีกตัว, logic กลางใน `src/lib`; `contracts` = Hardhat 2; `supabase` = migrations/config ของ Supabase CLI. Spec: `docs/superpowers/specs/2026-09-30-certchain-roadmap-design.md`

**Tech Stack:** pnpm 10, Node 22 (CI) / Node ≥22 (เครื่อง dev), TypeScript strict, Vite + React 18/19 (ตาม template ปัจจุบัน), Tailwind CSS v4, Vitest, Hardhat 2 + toolbox v5 + ethers v6, Supabase CLI (ผ่าน `pnpm dlx`), Vercel, GitHub Actions

## Global Constraints

- TS strict, ห้าม `any` (CLAUDE.md)
- API ทุก route ตอบ error เป็น `{ error: code }` เท่านั้น ห้ามส่ง error ดิบ; CORS อนุญาตเฉพาะ `APP_URL`
- ห้าม commit `.env` / private key — `.gitignore` ต้องมี `.env*` ตั้งแต่ commit แรกของ task ที่สร้างมัน
- ข้อความ UI ภาษาไทยใช้คำตาม `GLOSSARY.md` เท่านั้น; โค้ด/commit ภาษาอังกฤษ (Conventional Commits)
- เอกสาร (`PROJECT_PLAN.md` ฯลฯ) ต้องตรงกับของจริงเสมอ — ทุกการเบี่ยงบันทึกใน `DECISIONS.md` Deviation Log
- คำสั่งทั้งหมดรันจาก root ของ repo (worktree) ยกเว้นระบุ `-C <dir>`
- ขั้นที่มี 👤 = ผู้ใช้ทำเอง (สมัครบัญชี, login, private key) — agent ห้ามทำแทน ให้หยุดรอ

## เบี่ยงจาก spec (บันทึกใน Task 1)

1. Spec §4 เขียน route ไว้ที่ `apps/api/src/routes/` — Vercel บังคับให้ function อยู่ใน `apps/api/api/` จึงใช้ `api/*.ts` เป็น entry บาง ๆ และ logic อยู่ `src/`
2. Spec §6 เกณฑ์ "เอกสารไม่มีคำว่า Edge Function/Deno" — ใช้**ตารางแปลงคำ**ที่หัวเอกสาร + เขียนใหม่เฉพาะส่วนภาพรวม (§2, §3, §4, §7 หัว, §9, §12.10–12.11, §13, WORKFLOW Phase 3–4); โค้ดตัวอย่าง §15 (Deno) แปลงเป็น Node ตอนเขียน plan Phase 3 เพราะต้องเขียนใหม่พร้อม test อยู่แล้ว
3. Tailwind v4 (`@tailwindcss/vite`) แทนคำสั่ง v3 ใน PROJECT_PLAN §15.1; shadcn/ui เลื่อนไป init ตอน Phase 5 (ยังไม่มี component ให้ใช้)

---

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `CLAUDE.md`, `PROJECT_PLAN.md`, `WORKFLOW.md`, `DESIGN_SYSTEM.md`, `GLOSSARY.md`, `THESIS_MAP.md`, `DECISIONS.md`, `PROGRESS.md`, `TROUBLESHOOTING.md`, `README.md` | เอกสารโปรเจกต์ ย้ายจาก `D:/Blockchain Certificate/GLOSSARY/` |
| `prototype/**` | UI prototype JSX เดิม (อ้างอิงหน้าตา) |
| `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.env.example`, `.nvmrc` | root workspace |
| `apps/web/**` | React+TS app (Vite template + Tailwind) |
| `apps/api/package.json`, `tsconfig.json`, `vitest.config.ts` | config ของ API |
| `apps/api/src/lib/handler.ts` | `ApiError`, `json()`, `withHandler()` (CORS + error shape) |
| `apps/api/src/lib/handler.test.ts` | unit test ของ handler |
| `apps/api/api/health.ts` | `GET /api/health` |
| `contracts/package.json`, `hardhat.config.ts`, `tsconfig.json` | Hardhat project |
| `contracts/scripts/gen-wallets.ts` | สร้าง deployer + system wallet (👤 รัน) |
| `supabase/config.toml` | สร้างโดย `supabase init` |
| `.github/workflows/ci.yml`, `.github/workflows/keepalive.yml` | CI + กัน Supabase หลับ |

---

### Task 1: ย้ายเอกสารเข้า repo + บันทึกการตัดสินใจ

**Files:**
- Create (copy): `CLAUDE.md`, `PROJECT_PLAN.md`, `WORKFLOW.md`, `DESIGN_SYSTEM.md`, `GLOSSARY.md`, `THESIS_MAP.md`, `DECISIONS.md`, `PROGRESS.md`, `TROUBLESHOOTING.md`, `README.md`
- Modify: `DECISIONS.md`, `PROGRESS.md`, `THESIS_MAP.md`

**Interfaces:**
- Consumes: ไฟล์ใน `D:/Blockchain Certificate/GLOSSARY/`, spec §2 และ §5
- Produces: เอกสารที่ root; Task 2 แก้ไฟล์เหล่านี้ต่อ

- [ ] **Step 1: Copy เอกสาร**

```bash
cp "D:/Blockchain Certificate/GLOSSARY/"*.md .
ls *.md
```
Expected: เห็น 10 ไฟล์ข้างบน

- [ ] **Step 2: ลบลิงก์ Obsidian ท้าย `DECISIONS.md`**

ลบ 9 บรรทัดสุดท้ายที่เป็น `[[WORKFLOW]]` … `[[TROUBLESHOOTING]]` (บรรทัดแรก `[[WORKFLOW]]` ติดอยู่ท้ายตาราง Deviation Log) ให้ตาราง Deviation Log จบที่แถว `| | | | | |`

- [ ] **Step 3: กรอกตาราง "ชุดคำถามเริ่มต้น" ใน `DECISIONS.md`** — แทนตารางเดิมทั้งตารางด้วย:

```markdown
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
```

- [ ] **Step 4: กรอกตาราง "การตัดสินใจระหว่างทาง"** — แทนแถว `| D-001 | | | | | |` ด้วย:

```markdown
| D-001 | 2026-09-30 | Backend | Node.js + TypeScript (`apps/api`) บน Vercel Functions | Supabase Edge Functions (Deno): ไม่ตรงโครงร่างที่เขียน Node.js; Node.js + MySQL ล้วน: ต้องทำ auth/OTP/storage เอง | PROJECT_PLAN §2–4, §7, §9; WORKFLOW Phase 3–4; เล่มบท 2–3 |
| D-002 | 2026-09-30 | Database | Supabase (PostgreSQL + Auth + Storage) | MySQL ตามโครงร่าง: ไม่มี Auth/RLS/Storage ในตัว | เล่มบท 2 (เพิ่ม PostgreSQL, ตัด MongoDB/MySQL) |
| D-003 | 2026-09-30 | Scope | เต็มตามแผน (Phase 0–10, 5 บทบาท) | เท่าโครงร่าง 3 บทบาท: ผู้ใช้เลือกเต็ม | WORKFLOW ทั้งหมด |
| D-004 | 2026-09-30 | ผู้ตรวจสอบใบรับรอง | บุคคลทั่วไป ไม่ต้องสมัคร (โครงร่าง §5.2.4.1) | เฉพาะพันธมิตร (โครงร่าง §1): ขัดกับ §5.2.4.1 — อธิบายในเล่มว่า "พันธมิตร" = ผู้ออกใบ (ยืนยันกับอาจารย์ที่ปรึกษา) | เล่มบท 1, 3 |
| D-005 | 2026-09-30 | วิธีออกใบรับรอง | ระบบสร้าง PDF ฝัง QR (deterministic) | สถาบันอัปโหลดภาพเอง: ฝัง QR ไม่ได้, hash ไม่คงที่ | PROJECT_PLAN §12.1, §15.5; เล่มบท 3 |
| D-006 | 2026-09-30 | zkEVM / ZKP / Dual-Blockchain (โครงร่าง §9) | งานอนาคต | ทำจริง: เกินเวลาและ free tier | PROJECT_PLAN §12.15; เล่มบท 5 |
| D-007 | 2026-09-30 | ทางเปลี่ยนผ่านจาก prototype | monorepo ใหม่, prototype ย้ายไป `prototype/` | ต่อยอด JSX: ผิดกติกา CLAUDE.md, ต้องรื้อภายหลัง | — |
| D-008 | 2026-09-30 | Cron | Supabase pg_cron + pg_net ยิง `/api/cron/*` พร้อม `X-Cron-Secret` | Vercel Cron: free tier วันละครั้ง | PROJECT_PLAN §12.3, WORKFLOW Phase 4 |
```

- [ ] **Step 5: กรอก Deviation Log** — แทนแถว `| | | | | |` ด้วย:

```markdown
| 2026-09-30 | Backend = Supabase Edge Functions (Deno) | Node.js API บน Vercel (`apps/api`) | D-001 | ✅ ตารางแปลงคำ + ส่วนภาพรวม (Phase 0 Task 2); โค้ด §15 แปลงใน Phase 3 |
| 2026-09-30 | route อยู่ `apps/api/src/routes/` (spec §4) | entry อยู่ `apps/api/api/*.ts`, logic อยู่ `src/` | Vercel บังคับโฟลเดอร์ `api/` | ✅ |
| 2026-09-30 | Tailwind v3 + shadcn init ใน Phase 0 (§15.1) | Tailwind v4 (`@tailwindcss/vite`); shadcn init ใน Phase 5 | v4 เป็นเวอร์ชันปัจจุบัน; ยังไม่มี component | ✅ |
| 2026-09-30 | โครงร่าง: Node.js + MySQL, บทที่ 2 มี MongoDB | Node.js + PostgreSQL (Supabase) | D-001, D-002 | แก้เล่มใน Phase 10 (THESIS_MAP) |
```

- [ ] **Step 6: อัปเดต `PROGRESS.md`**

แก้ส่วนหัวและสถานะ:
```markdown
อัปเดตล่าสุด: `2026-09-30` โดย: `Claude Opus 5.5`
```
```markdown
- **Phase:** 0 — ตัดสินใจ + เตรียมบัญชี + Scaffold
- **กำลังทำ:** Phase 0 ตาม `docs/superpowers/plans/2026-09-30-phase-0-bootstrap.md`
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** ทำ task ถัดไปที่ยังไม่ติ๊กใน plan Phase 0
```
ตาราง Phase: แถว `| 0 Scaffold | ⬜ | | |` → `| 0 Scaffold | 🔄 | 2026-09-30 | |`
ตาราง "ของจริงที่มีอยู่แล้ว": แถว Repo → `` | Repo | `https://github.com/Setto-TSET/blockchain-certificate` | ``; แถว `Edge Functions ที่ deploy แล้ว` → `API routes ที่ deploy แล้ว`
Changelog: เพิ่มบรรทัดบนสุด
```markdown
- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
```

- [ ] **Step 7: เพิ่มรายการเล่มใน `THESIS_MAP.md`**

ใต้ตาราง "แนวคำถามที่กรรมการมักถาม" เพิ่มแถว:
```markdown
| ทำไมไม่ใช้ MySQL ตามโครงร่าง | `DECISIONS.md` D-001, D-002 — PostgreSQL มี Row Level Security และ Supabase ให้ Auth/Storage ฟรี; ยังใช้ Node.js ตามโครงร่าง |
| โครงร่างบอกเฉพาะพันธมิตรตรวจสอบได้ แต่ระบบให้ทุกคนตรวจ | `DECISIONS.md` D-004 — พันธมิตร = สถาบันผู้ออกใบ; การตรวจสอบเปิดสาธารณะตามขอบเขต 5.2.4.1 |
| ทำไมไม่ทำ zkEVM/ZKP ตามข้อ 9 ของโครงร่าง | `DECISIONS.md` D-006 — ระบุเป็นงานอนาคตในบทที่ 5 |
```
ใต้ "เอกสารที่ต้องส่งมอบพร้อมเล่ม" เพิ่มหัวข้อใหม่:
```markdown
## สิ่งที่ต้องแก้ในเล่มให้ตรงระบบจริง (จาก Gap Analysis 2026-09-30)

- [ ] บทที่ 2: ตัดหัวข้อ MongoDB; เพิ่ม PostgreSQL/Supabase, Solidity/Smart Contract, IPFS/Pinata, SHA-256 ให้ครบ (D-001, D-002)
- [ ] บทที่ 3: ภาพสถาปัตยกรรมใช้ Node.js API + Supabase แทน Node.js + MySQL (spec §3)
- [ ] ทั้งเล่ม: ใช้คำตาม `GLOSSARY.md` — "ใบรับรอง" แทน "เกียรติบัตร", "ตรวจสอบแล้ว" แทน "Verified"
- [ ] บทที่ 1/3: อธิบาย D-004 (ผู้ตรวจสอบ = บุคคลทั่วไป)
- [ ] บทที่ 5: zkEVM/ZKP/Dual-Blockchain เป็นงานอนาคต (D-006)
```

- [ ] **Step 8: ตรวจ**

```bash
grep -c "D-00" DECISIONS.md
grep -n "\[\[" DECISIONS.md || echo "no obsidian links"
```
Expected: ตัวเลข ≥ 10 (8 แถว D-00x + 2 แถวใน Deviation Log ที่อ้าง D-00x); `no obsidian links`

- [ ] **Step 9: Commit**

```bash
git add *.md
git commit -m "docs: move planning docs into repo and record decisions"
```

---

### Task 2: แก้เอกสารให้ตรง Node.js API

**Files:**
- Modify: `PROJECT_PLAN.md`, `WORKFLOW.md`, `CLAUDE.md`, `README.md`, `TROUBLESHOOTING.md`

**Interfaces:**
- Consumes: เอกสารจาก Task 1
- Produces: เอกสารที่ Phase ถัดไปอ่าน; ชื่อ `apps/api/src/lib/handler.ts` (Task 5) ต้องตรงกับที่เขียนที่นี่

- [ ] **Step 1: ใส่ตารางแปลงคำ** — ใน `PROJECT_PLAN.md` แทรกหลังบรรทัดชื่อเรื่อง (บรรทัด 1) และใน `WORKFLOW.md` แทรกหลัง blockquote หัวไฟล์:

```markdown
> **⚠️ อัปเดต 2026-09-30 (DECISIONS D-001):** หลังบ้านเปลี่ยนจาก Supabase Edge Functions (Deno) เป็น **Node.js API บน Vercel (`apps/api`)** — ถ้าเจอคำเดิมในเอกสาร ให้แปลงตามตารางนี้
>
> | คำเดิม | ใช้จริง |
> |---|---|
> | Edge Function `xxx` | ⇒ route `POST /api/xxx` ใน `apps/api/api/xxx.ts` |
> | `supabase/functions/_shared/*` | ⇒ `apps/api/src/lib/*` |
> | `Deno.env.get("X")` | ⇒ `process.env.X` |
> | `Deno.readFile(...)` | ⇒ `fs.promises.readFile(...)` |
> | `supabase functions serve` | ⇒ `pnpm -C apps/api dev` (`vercel dev`) |
> | `supabase functions deploy` / `supabase secrets set` | ⇒ deploy Vercel project `certchain-api` / Vercel Environment Variables |
> | `EdgeRuntime.waitUntil(p)` | ⇒ `waitUntil(p)` จาก `@vercel/functions` |
> | `supabase.functions.invoke("xxx", …)` | ⇒ `apiFetch("/api/xxx", …)` ใน `apps/web/src/lib/api.ts` |
> | pg_cron เรียก Edge Function | ⇒ pg_cron + `net.http_post` เรียก `/api/cron/xxx` พร้อม header `X-Cron-Secret` |
```

- [ ] **Step 2: แก้ `PROJECT_PLAN.md` §2** — แทนสองแถวในตาราง Tech Stack:

`| Backend / DB | Supabase (PostgreSQL + Auth + Storage + Edge Functions บน Deno) |` →
```markdown
| Backend / API | Node.js + TypeScript (`apps/api`) รันเป็น Vercel Functions — ตรวจ JWT ของ Supabase, เขียน DB ด้วย service role |
| DB / Auth / Storage | Supabase (PostgreSQL + Auth + Storage), cron ด้วย pg_cron + pg_net |
```
`| Hash | SHA-256 ของไฟล์ต้นฉบับ (คำนวณใน Edge Function) |` → `| Hash | SHA-256 ของไฟล์ต้นฉบับ (คำนวณใน `apps/api`) |`

§2.2 ข้อ 4: `ฝั่ง server อยู่ใน \`_shared/chain.ts\`` → `ฝั่ง server อยู่ใน \`apps/api/src/lib/chain.ts\``
§2.2 ข้อ 5: แทนทั้งข้อด้วย
```markdown
5. **Business rules อยู่ฝั่ง server** — `apps/api` แยก logic เป็นฟังก์ชัน pure (`src/logic/`) ออกจาก HTTP layer (`api/*.ts` + `src/lib/handler.ts`) เพื่อ test ได้และย้าย framework ได้โดยไม่แตะ logic
```

- [ ] **Step 3: แก้ `PROJECT_PLAN.md` §3** — แทน code block แผนภาพเดิม (ตั้งแต่ `[Browser: React+TS]` ถึง `[Pinata / IPFS]     [Sepolia: CertificateRegistry.sol]`) ด้วย:

```
[Browser: React+TS]
      │ supabase-js: Auth, อ่านข้อมูลผ่าน RLS, Storage (อ่าน)
      │ apiFetch (Bearer JWT): ทุก mutation สำคัญ
      ▼
[apps/api: Node.js + TS บน Vercel Functions]
  ├─ lib/handler.ts  → CORS, ตรวจ JWT + role, zod, { error: code }
  ├─ issue-certificate   → render PDF → hash → Pinata → contract.issue() → บันทึก tx
  ├─ revoke-certificate  → contract.revoke() → อัปเดตสถานะ
  ├─ verify-certificate  → อ่านจาก contract (public, ไม่ต้อง auth)
  ├─ approve-institution → contract.approveIssuer() + อัปเดต DB
  └─ create-wallet       → สร้าง wallet, เข้ารหัส private key, บันทึก
        │                 │                     │
        ▼                 ▼                     ▼
[Supabase: Postgres/Auth/Storage]  [Pinata / IPFS]  [Sepolia: CertificateRegistry.sol]
        ▲
   pg_cron + pg_net ──► /api/cron/* (X-Cron-Secret)
```

- [ ] **Step 4: แก้ `PROJECT_PLAN.md` §4** — ในแผนผังโฟลเดอร์:
  - `│   │   ├── lib/api.ts         ← wrapper เรียก Edge Functions` → `│   │   ├── lib/api.ts         ← apiFetch() เรียก apps/api`
  - แทนบล็อก `├── supabase/` ทั้งบล็อก (ตั้งแต่ `├── supabase/` ถึง `│   └── config.toml`) ด้วย:
```
├── apps/api/                  ← Node.js + TS (Vercel Functions)
│   ├── api/                   ← 1 ไฟล์ = 1 route (health.ts, issue-certificate.ts, cron/reconcile-txs.ts, …)
│   └── src/
│       ├── lib/               (handler.ts, supabaseAdmin.ts, chain.ts, pinata.ts, crypto.ts, notify.ts, wallets/, scan/)
│       └── logic/             (business rules แบบ pure function + test)
├── supabase/
│   ├── migrations/            ← 0001_init.sql, 0002_extensions.sql, …
│   ├── seed.sql
│   └── config.toml
├── prototype/                 ← UI prototype JSX เดิม (อ้างอิงหน้าตา — ลบใน Phase 7)
```

- [ ] **Step 5: แก้หัว §7 และ §9, §12.10, §12.11, §13**
  - `## 7. Edge Functions (Deno + TypeScript)` → `## 7. API Routes (\`apps/api\`, Node.js + TypeScript)`
  - บรรทัดถัดมา `ทุกฟังก์ชันตรวจ JWT ด้วย \`supabaseClient.auth.getUser()\`` คงไว้; `### \`_shared/\`` → `### \`src/lib/\``
  - §9: `# supabase functions (set ด้วย \`supabase secrets set\`)` → `# apps/api (ตั้งใน Vercel Environment Variables ของ project certchain-api)`; เพิ่มใต้ `APP_URL=...` บรรทัด `CRON_SECRET=               # สุ่ม 32 bytes hex, ใส่ใน pg_cron header ด้วย` และ `SUPABASE_ANON_KEY=`; ในส่วน `# web` เพิ่ม `VITE_API_URL=http://localhost:3000`
  - §12.10: `Edge Functions ด้วย \`supabase functions deploy\`` → `API ด้วย Vercel project \`certchain-api\``; `Sentry (web + edge)` → `Sentry (web + api)`
  - §12.11: `- Edge Functions: script \`tests/edge.test.ts\` ยิง local \`supabase functions serve\`` → `- API: Vitest ใน \`apps/api\` (logic แบบ pure + handler) และ \`scripts/api-smoke.sh\` ยิง \`pnpm -C apps/api dev\``
  - §13 Phase 3: `### Phase 3 — Edge Functions` → `### Phase 3 — API Routes`; `- [ ] \`_shared\` (chain, pinata, crypto)` → `- [ ] \`apps/api/src/lib\` (chain, pinata, crypto)`; `- [ ] \`_shared/notify.ts\` + Resend…` → `- [ ] \`src/lib/notify.ts\` + Resend, log-login, rate limit, Turnstile verify`; `- [ ] ทดสอบด้วย \`supabase functions serve\` + curl` → `- [ ] ทดสอบด้วย \`pnpm -C apps/api dev\` + curl`
  - §14 (13.2 มาตรฐานโค้ด): `- ทุก Edge Function:` → `- ทุก API route:`

- [ ] **Step 6: เพิ่ม G6 (สถานะออนไลน์) ใน `PROJECT_PLAN.md`**
  - ใน `create table profiles` เพิ่มบรรทัดก่อน `created_at timestamptz default now(),`:
```sql
  last_seen_at timestamptz,      -- อัปเดตโดย apps/api (throttle 5 นาที) ใช้แสดงออนไลน์/ออฟไลน์ใน admin dashboard
```
  - §8 เจ้าหน้าที่ระบบ บรรทัด `- \`dashboard\` — ผู้ใช้แยก role, …` ต่อท้ายด้วย `, ผู้ใช้ออนไลน์/ออฟไลน์ (ออนไลน์ = \`last_seen_at\` ภายใน 5 นาที, ตามรูปที่ 36 ในโครงร่าง)`

- [ ] **Step 7: แก้ `WORKFLOW.md`**
  - Phase 2 เกณฑ์ผ่าน: `export ABI ไป \`supabase/functions/_shared/CertificateRegistry.abi.json\`` → `export ABI ไป \`apps/api/src/lib/CertificateRegistry.abi.json\``
  - `## Phase 3 — Edge Functions แก่นระบบ (3–4 วัน)` → `## Phase 3 — API Routes แก่นระบบ (3–4 วัน)`
  - ข้อ 1: `1. **\`_shared/\`** — cors, supabaseAdmin,` → `1. **\`apps/api/src/lib/\`** — handler (มีแล้วจาก Phase 0), supabaseAdmin,`
  - ข้อ 2: `2. **\`_shared/wallets/\`**` → `2. **\`apps/api/src/lib/wallets/\`**`
  - `ระหว่างทาง: \`supabase functions serve --env-file .env\` + \`scripts/edge-smoke.sh\`` → `ระหว่างทาง: \`pnpm -C apps/api dev\` + \`scripts/api-smoke.sh\``
  - `- [ ] deploy จริง: \`supabase functions deploy\` ทุกตัว + \`supabase secrets set\` ครบ` → `- [ ] deploy จริง: Vercel project \`certchain-api\` + Environment Variables ครบตาม \`.env.example\``
  - `## Phase 4 — Edge Functions เสริม + cron (2–3 วัน)` → `## Phase 4 — API Routes เสริม + cron (2–3 วัน)`
  - `2. \`issue-batch\` (\`EdgeRuntime.waitUntil\`, chunk 10,` → `2. \`issue-batch\` (\`waitUntil\` จาก \`@vercel/functions\`, chunk 10,`
  - ข้อ 3: `\`reconcile-txs\` → pg_cron ทุก 2 นาที` → `\`/api/cron/reconcile-txs\` → pg_cron ทุก 2 นาที (header \`X-Cron-Secret\`)`
  - `- [ ] kill \`functions serve\` กลาง batch` → `- [ ] kill \`pnpm -C apps/api dev\` กลาง batch`
  - Phase 7 ข้อ 5: `Edge Function \`export-r` … → คำว่า `Edge Function` → `API route`
  - Phase 10 ข้อ 2: `\`supabase secrets set\` prod` → `Vercel env (prod) ของ certchain-api`

- [ ] **Step 8: แก้ `CLAUDE.md`, `README.md`, `TROUBLESHOOTING.md`**
  - `CLAUDE.md`: `| Edge Functions | §7 |` → `| API routes (\`apps/api\`) | §7 (+ตารางแปลงคำหัวไฟล์) |`; `- ทุก Edge Function:` → `- ทุก API route (\`apps/api\`, ผ่าน \`withHandler\`):`; ในตารางโมเดล `Edge Function` → `API route`; ใต้หัว `## โปรเจกต์` บรรทัด stack → `React+TS (ยืนยัน) | Node.js API บน Vercel | Supabase (Postgres/Auth/Storage) | Sepolia | Pinata/IPFS | ทุกอย่างใช้ free tier`
  - `README.md`: บรรทัดเทคโนโลยี → `React + TypeScript (Vite) · Node.js API (Vercel Functions) · Supabase (PostgreSQL, Auth, Storage) · Solidity + Hardhat · Ethereum Sepolia · Pinata (IPFS) · Tailwind`; `supabase/        migrations + Edge Functions` → `apps/api/        Node.js API (Vercel Functions)` และเพิ่ม `supabase/        migrations + seed` และ `prototype/       UI prototype เดิม (อ้างอิง)`; `supabase functions serve      # รัน Edge Functions ในเครื่อง` → `pnpm -C apps/api dev          # รัน API ในเครื่อง (vercel dev)`; `pnpm -C contracts hardhat test` → `pnpm -C contracts test`
  - `TROUBLESHOOTING.md` หัว `### [Edge] Function timeout ตอนทำ batch`: → `### [API] Function timeout ตอนทำ batch`; สาเหตุ → `Vercel Function มีเพดานเวลา (ค่าจริงดู DECISIONS.md หลัง Phase 0 Task 8)`; วิธีแก้ `\`EdgeRuntime.waitUntil()\`` → `\`waitUntil()\` จาก \`@vercel/functions\``; หัว `### [Edge] CORS error ในเบราว์เซอร์` → `### [API] CORS error ในเบราว์เซอร์`

- [ ] **Step 9: ตรวจว่าเหลือคำเดิมเฉพาะในตารางแปลงคำและโค้ด §15**

```bash
awk '/^## 15\./{exit} /Edge Function|Deno|functions serve|_shared/ && !/⇒/ {print FILENAME":"FNR": "$0}' PROJECT_PLAN.md
grep -n "Edge Function\|Deno\|functions serve\|_shared\|EdgeRuntime" WORKFLOW.md CLAUDE.md README.md TROUBLESHOOTING.md PROGRESS.md | grep -v "⇒"
```
Expected: บรรทัดที่เหลือ (ถ้ามี) เป็นคำอธิบายใน §5 SQL comment เช่น `-- insert ทำผ่าน Edge Function register-institution` → แก้ทุกบรรทัดที่เหลือเป็น `API route <ชื่อ>` แล้วรันซ้ำจนไม่มี output

- [ ] **Step 10: Commit**

```bash
git add *.md
git commit -m "docs: switch plan from Edge Functions to Node.js API on Vercel"
```

---

### Task 3: ย้าย prototype ไป `prototype/`

**Files:**
- Move: `src/` → `prototype/src/`, `index.html`, `standalone.html`, `vite.config.js`, `package.json`, `package-lock.json` → `prototype/`

**Interfaces:**
- Produces: root ว่างสำหรับ workspace (Task 4)

- [ ] **Step 1: ย้าย**

```bash
mkdir prototype
git mv src index.html standalone.html vite.config.js package.json package-lock.json prototype/
ls prototype
```
Expected: `index.html  package-lock.json  package.json  src  standalone.html  vite.config.js`

- [ ] **Step 2: ตรวจว่ายัง build ได้จากที่ใหม่**

```bash
npm --prefix prototype ci
npm --prefix prototype run build
```
Expected: `✓ built in …`

- [ ] **Step 3: ใส่ README สั้นใน prototype**

สร้าง `prototype/README.md`:
```markdown
# prototype/

UI prototype เดิม (React JSX + mock data) ใช้เป็นต้นแบบหน้าตาและข้อความตอนทำ Phase 5–7 เท่านั้น — ไม่อยู่ใน pnpm workspace และไม่ deploy
รัน: `npm --prefix prototype ci && npm --prefix prototype run dev` หรือเปิด `standalone.html` ตรง ๆ
ลบทั้งโฟลเดอร์เมื่อจบ Phase 7 (DECISIONS D-007)
```

- [ ] **Step 4: Commit**

```bash
git add -A prototype
git commit -m "chore: move UI prototype into prototype/"
```

---

### Task 4: Root workspace + `apps/web`

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.nvmrc`, `.env.example`
- Create (generated): `apps/web/**`
- Modify: `apps/web/vite.config.ts`, `apps/web/src/index.css`, `apps/web/src/App.tsx`, `apps/web/package.json`, `apps/web/tsconfig.app.json`

**Interfaces:**
- Produces: `pnpm -r build|typecheck|test` ที่ root; `apps/web` scripts `dev`, `build`, `lint`, `typecheck`

- [ ] **Step 1: ติดตั้ง pnpm**

```bash
npm install -g pnpm@10
pnpm -v
```
Expected: `10.x.x`

- [ ] **Step 2: สร้าง root files**

`package.json`:
```json
{
  "name": "certchain",
  "private": true,
  "scripts": {
    "build": "pnpm -r --if-present build",
    "typecheck": "pnpm -r --if-present typecheck",
    "test": "pnpm -r --if-present test"
  }
}
```
แล้วรัน `npm pkg set packageManager="pnpm@$(pnpm -v)"`

`pnpm-workspace.yaml`:
```yaml
packages:
  - apps/*
  - contracts
```

`.nvmrc`:
```
22
```

`.gitignore`:
```
node_modules/
dist/
.vercel/
.env
.env.*
!.env.example
coverage/
contracts/artifacts/
contracts/cache/
contracts/typechain-types/
supabase/.temp/
supabase/.branches/
```

`.env.example` — คัดลอกบล็อกใน `PROJECT_PLAN.md` §9 (ฉบับที่แก้แล้วใน Task 2) ทั้งบล็อกมาเป็นไฟล์นี้ (ไม่มีค่าจริง)

- [ ] **Step 3: สร้าง `apps/web` จาก template**

```bash
pnpm create vite@latest apps/web --template react-ts
```
ถ้ามี prompt ถามว่าจะติดตั้ง/รันทันที ให้ตอบ **No**

- [ ] **Step 4: ติดตั้ง Tailwind v4 และ deps ของแผน**

```bash
pnpm -C apps/web add @supabase/supabase-js @tanstack/react-query react-router-dom react-hook-form zod @hookform/resolvers
pnpm -C apps/web add -D tailwindcss @tailwindcss/vite
```

แก้ `apps/web/vite.config.ts`:
```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

แทนเนื้อหา `apps/web/src/index.css` ทั้งไฟล์ด้วย:
```css
@import "tailwindcss";
```

ลบ `apps/web/src/App.css` และแทน `apps/web/src/App.tsx` ด้วย:
```tsx
export default function App() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold">CertChain</h1>
      <p>ระบบแฟ้มสะสมผลงานและใบรับรองบนบล็อกเชน — อยู่ระหว่างพัฒนา</p>
    </main>
  );
}
```
ลบไฟล์ที่ template ใส่มาแต่ไม่ใช้แล้ว: `apps/web/src/assets/react.svg`, `apps/web/public/vite.svg` (และลบ `<link rel="icon" …vite.svg>` ใน `apps/web/index.html`)

- [ ] **Step 5: เพิ่ม script `typecheck` และยืนยัน strict**

```bash
npm pkg set scripts.typecheck="tsc -b" --prefix apps/web
grep -n '"strict"' apps/web/tsconfig.app.json
```
Expected: `"strict": true` (template ตั้งไว้แล้ว — ถ้าไม่มี ให้เพิ่มใน `compilerOptions`)

- [ ] **Step 6: ติดตั้งและตรวจ**

```bash
pnpm install
pnpm -C apps/web lint
pnpm -C apps/web typecheck
pnpm -C apps/web build
```
Expected: ทั้งหมดผ่าน, build ขึ้น `✓ built in`

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-workspace.yaml pnpm-lock.yaml .gitignore .nvmrc .env.example apps/web
git commit -m "chore: scaffold pnpm workspace and web app"
```

---

### Task 5: `apps/api` — handler กลาง + `GET /api/health`

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/vitest.config.ts`, `apps/api/src/lib/handler.ts`, `apps/api/src/lib/handler.test.ts`, `apps/api/api/health.ts`

**Interfaces:**
- Produces (Phase 3 ใช้ต่อ):
  - `class ApiError extends Error { constructor(status: number, code: string) }` — `status: number`, `code: string`
  - `json(body: unknown, status?: number, headers?: HeadersInit): Response`
  - `withHandler(fn: (req: Request) => Promise<Response>): (req: Request) => Promise<Response>` — ตอบ `OPTIONS` = 204, ใส่ CORS header เมื่อ `Origin` === `process.env.APP_URL`, จับ `ApiError` → `{ error: code }` ตาม status, error อื่น → 500 `{ error: "internal_error" }`

- [ ] **Step 1: สร้าง package**

`apps/api/package.json`:
```json
{
  "name": "@certchain/api",
  "private": true,
  "scripts": {
    "dev": "npx vercel dev --listen 3000",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```
(ไม่ใส่ `"type": "module"` — Vercel compile เป็น CommonJS ทำให้ import แบบไม่มีนามสกุลทำงานได้)

```bash
pnpm -C apps/api add -D typescript vitest @types/node
```

`apps/api/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["api", "src"]
}
```

`apps/api/vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
```

- [ ] **Step 2: เขียน test ที่ต้อง fail**

`apps/api/src/lib/handler.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, json, withHandler } from "./handler";

const APP = "http://localhost:5173";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("json", () => {
  it("returns JSON body with status", async () => {
    const res = json({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe("withHandler", () => {
  it("passes through the handler response", async () => {
    const h = withHandler(async () => json({ ok: true }));
    const res = await h(new Request("http://x/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("maps ApiError to { error: code } with its status", async () => {
    const h = withHandler(async () => {
      throw new ApiError(403, "forbidden");
    });
    const res = await h(new Request("http://x/api/y"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });

  it("hides unknown errors as internal_error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const h = withHandler(async () => {
      throw new Error("db password leaked in message");
    });
    const res = await h(new Request("http://x/api/y"));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "internal_error" });
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("answers OPTIONS with 204 without calling the handler", async () => {
    vi.stubEnv("APP_URL", APP);
    const fn = vi.fn(async () => json({}));
    const res = await withHandler(fn)(
      new Request("http://x/api/y", { method: "OPTIONS", headers: { Origin: APP } }),
    );
    expect(res.status).toBe(204);
    expect(fn).not.toHaveBeenCalled();
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
  });

  it("adds CORS only for APP_URL origin", async () => {
    vi.stubEnv("APP_URL", APP);
    const h = withHandler(async () => json({ ok: true }));
    const ok = await h(new Request("http://x/api/y", { headers: { Origin: APP } }));
    const evil = await h(new Request("http://x/api/y", { headers: { Origin: "https://evil.example" } }));
    expect(ok.headers.get("access-control-allow-origin")).toBe(APP);
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("adds CORS headers to error responses too", async () => {
    vi.stubEnv("APP_URL", APP);
    const h = withHandler(async () => {
      throw new ApiError(401, "unauthorized");
    });
    const res = await h(new Request("http://x/api/y", { headers: { Origin: APP } }));
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
  });
});
```

- [ ] **Step 3: รันให้ fail**

```bash
pnpm install
pnpm -C apps/api test
```
Expected: FAIL — `Failed to resolve import "./handler"`

- [ ] **Step 4: เขียน implementation**

`apps/api/src/lib/handler.ts`:
```ts
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  h.set("content-type", "application/json");
  return new Response(JSON.stringify(body), { status, headers: h });
}

function withCors(req: Request, res: Response): Response {
  const origin = req.headers.get("origin");
  if (!origin || origin !== process.env.APP_URL) return res;
  const headers = new Headers(res.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-headers", "authorization, content-type, x-cron-secret");
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("vary", "Origin");
  return new Response(res.body, { status: res.status, headers });
}

export function withHandler(
  fn: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === "OPTIONS") return withCors(req, new Response(null, { status: 204 }));
    try {
      return withCors(req, await fn(req));
    } catch (err) {
      if (err instanceof ApiError) return withCors(req, json({ error: err.code }, err.status));
      console.error(err);
      return withCors(req, json({ error: "internal_error" }, 500));
    }
  };
}
```

- [ ] **Step 5: รันให้ผ่าน**

```bash
pnpm -C apps/api test
```
Expected: PASS 7 tests

- [ ] **Step 6: เพิ่ม route health**

`apps/api/api/health.ts`:
```ts
import { json, withHandler } from "../src/lib/handler";

const handle = withHandler(async () => json({ ok: true }));

export { handle as GET, handle as OPTIONS };
```

```bash
pnpm -C apps/api typecheck
```
Expected: ไม่มี error

- [ ] **Step 7: Commit**

```bash
git add apps/api pnpm-lock.yaml
git commit -m "feat(api): add shared handler with CORS and error mapping, health route"
```

---

### Task 6: `contracts` — Hardhat project

**Files:**
- Create: `contracts/package.json`, `contracts/hardhat.config.ts`, `contracts/tsconfig.json`, `contracts/scripts/gen-wallets.ts`, `contracts/contracts/.gitkeep`

**Interfaces:**
- Produces: `pnpm -C contracts build` (compile) และ `pnpm -C contracts test`; network `sepolia` ใช้ได้เมื่อมี `SEPOLIA_RPC_URL` + `DEPLOYER_PRIVATE_KEY` ใน `.env` root; Phase 2 เพิ่ม `CertificateRegistry.sol`

- [ ] **Step 1: สร้าง package และติดตั้ง**

`contracts/package.json`:
```json
{
  "name": "@certchain/contracts",
  "private": true,
  "scripts": {
    "build": "hardhat compile",
    "test": "hardhat test",
    "gen-wallets": "hardhat run scripts/gen-wallets.ts"
  }
}
```

```bash
pnpm -C contracts add -D hardhat@^2.22 @nomicfoundation/hardhat-toolbox@^5 ethers@^6 dotenv typescript ts-node @types/node
pnpm -C contracts add @openzeppelin/contracts
```

- [ ] **Step 2: Config (ไม่พังเมื่อยังไม่มี `.env`)**

`contracts/hardhat.config.ts`:
```ts
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config({ path: "../.env" });

const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ETHERSCAN_API_KEY } = process.env;

const config: HardhatUserConfig = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks:
    SEPOLIA_RPC_URL && DEPLOYER_PRIVATE_KEY
      ? { sepolia: { url: SEPOLIA_RPC_URL, accounts: [DEPLOYER_PRIVATE_KEY] } }
      : {},
  etherscan: { apiKey: ETHERSCAN_API_KEY ?? "" },
  gasReporter: { enabled: process.env.REPORT_GAS === "true", currency: "USD" },
};

export default config;
```

`contracts/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "es2020",
    "module": "commonjs",
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "strict": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

สร้างไฟล์ว่าง `contracts/contracts/.gitkeep`

- [ ] **Step 3: script สร้าง wallet**

`contracts/scripts/gen-wallets.ts`:
```ts
import { Wallet } from "ethers";

// Prints fresh keys once. Copy them into the root .env and a password manager; never commit them.
for (const name of ["DEPLOYER", "SYSTEM_WALLET"]) {
  const w = Wallet.createRandom();
  console.log(`# ${name} address: ${w.address}`);
  console.log(`${name}_PRIVATE_KEY=${w.privateKey}`);
}
```

- [ ] **Step 4: ตรวจ compile**

```bash
pnpm install
pnpm -C contracts build
```
Expected: `Nothing to compile` (ยังไม่มี .sol) และ exit code 0. ถ้า Hardhat แจ้ง Node version ไม่รองรับแล้ว error ให้ใช้ Node 22 (`nvm use 22` หรือ volta) แล้วบันทึกใน `TROUBLESHOOTING.md`

- [ ] **Step 5: Commit**

```bash
git add contracts pnpm-lock.yaml
git commit -m "chore: scaffold hardhat contracts package"
```

---

### Task 7: Supabase init + CI + keepalive

**Files:**
- Create: `supabase/config.toml` (generated), `.github/workflows/ci.yml`, `.github/workflows/keepalive.yml`

**Interfaces:**
- Consumes: scripts จาก Task 4–6 (`lint`, `typecheck`, `build`, `test`)

- [ ] **Step 1: supabase init**

```bash
pnpm dlx supabase init
```
ถ้าถามเรื่อง VS Code/IntelliJ settings ให้ตอบ **N**
Expected: มี `supabase/config.toml`

- [ ] **Step 2: CI**

`.github/workflows/ci.yml`:
```yaml
name: ci
on:
  push: { branches: [main] }
  pull_request: {}
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm -C apps/web lint
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
```

- [ ] **Step 3: keepalive**

`.github/workflows/keepalive.yml`:
```yaml
name: supabase-keepalive
on:
  schedule: [{ cron: "0 3 * * *" }]
  workflow_dispatch: {}
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: Ping Supabase REST
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_ANON_KEY: ${{ secrets.SUPABASE_ANON_KEY }}
        run: |
          if [ -z "$SUPABASE_URL" ]; then echo "SUPABASE_URL secret not set, skipping"; exit 0; fi
          curl -fsS "$SUPABASE_URL/rest/v1/" -H "apikey: $SUPABASE_ANON_KEY" -o /dev/null
```

- [ ] **Step 4: ตรวจ workflow เดียวกับ CI ในเครื่อง**

```bash
pnpm install --frozen-lockfile && pnpm -C apps/web lint && pnpm typecheck && pnpm test && pnpm build
```
Expected: ทุกคำสั่งผ่าน (api test 7 passed, contracts compile ผ่าน, web build ผ่าน)

- [ ] **Step 5: Commit + push แล้วดู CI**

```bash
git add supabase .github
git commit -m "ci: add workspace CI and Supabase keepalive"
git push
gh run list --limit 1
```
Expected: run ล่าสุดของ `ci` เป็น `completed success` (รอจนเสร็จด้วย `gh run watch`)

---

### Task 8: 👤 บัญชี + deploy + checkpoint Phase 0

**Files:**
- Modify: `DECISIONS.md`, `PROGRESS.md`

**Interfaces:**
- Consumes: ทุก task ก่อนหน้า
- Produces: ค่าใน `.env` (ไม่ commit), Vercel projects `certchain-web` และ `certchain-api`, ค่าเพดานเวลา function

- [ ] **Step 1: 👤 สมัครบัญชีและเก็บค่า** — ทำตาม `WORKFLOW.md` §0.2 ข้อ 1–6 (Supabase, Pinata, Alchemy, Resend, Turnstile, Etherscan) แล้วสร้าง `.env` ที่ root จาก `.env.example`
- [ ] **Step 2: 👤 link Supabase**

```bash
pnpm dlx supabase login
pnpm dlx supabase link --project-ref <PROJECT_REF ของคุณ>
```

- [ ] **Step 3: 👤 สร้าง wallet และเติม ETH**

```bash
pnpm -C contracts gen-wallets
```
คัดลอก 2 private key ลง `.env` (`DEPLOYER_PRIVATE_KEY`, `SYSTEM_WALLET_PRIVATE_KEY`) และ password manager — **อย่าวาง key ในแชต** — แล้วขอ Sepolia ETH ≥ 0.1 ต่อ address จาก faucet

- [ ] **Step 4: 👤 Vercel** — ที่ vercel.com import repo นี้ 2 ครั้ง:
  - `certchain-web`: Root Directory `apps/web`, Framework Vite
  - `certchain-api`: Root Directory `apps/api`, Framework Other; Environment Variables: `APP_URL` = URL ของ certchain-web
  แจ้ง URL ทั้งสองกลับมา

- [ ] **Step 5: ตรวจ health บน preview**

```bash
curl -s https://<certchain-api URL>/api/health
curl -s -o /dev/null -w "%{http_code}\n" -X OPTIONS -H "Origin: https://<certchain-web URL>" https://<certchain-api URL>/api/health
```
Expected: `{"ok":true}` และ `204`

- [ ] **Step 6: บันทึกเพดานเวลา function** — เปิด Vercel project `certchain-api` → Settings → Functions ดูค่า Max Duration ของ plan ปัจจุบัน แล้วเพิ่มแถวใน `DECISIONS.md` ตาราง "การตัดสินใจระหว่างทาง":

```markdown
| D-009 | <วันที่> | เพดานเวลา Vercel Function | <ค่าที่เห็น> วินาที → issue-batch ทำ chunk ละ 10 ใบต่อ request และให้ cron reconcile-txs เก็บงานค้าง | — | WORKFLOW Phase 4 |
```

- [ ] **Step 7: Checkpoint Phase 0** — ติ๊กทุกข้อ:
  - [ ] `pnpm -C apps/web dev` เปิด http://localhost:5173 ได้
  - [ ] `pnpm -C contracts build` ผ่าน
  - [ ] `pnpm test` ผ่าน (api 7 tests)
  - [ ] `GET /api/health` บน Vercel ตอบ `{"ok":true}`
  - [ ] `git log -p | grep -E "PRIVATE_KEY=0x[0-9a-fA-F]{64}|eyJhbGciOi"` ไม่มีผล (ไม่มี secret ใน history)
  - [ ] `DECISIONS.md` ครบ 9 ข้อ + D-001–D-009
  - [ ] ทั้ง 2 wallet มี ETH (เช็ก sepolia.etherscan.io)
  - [ ] CI บน GitHub เขียว

- [ ] **Step 8: อัปเดต `PROGRESS.md` และ commit**

แถว `| 0 Scaffold | 🔄 | 2026-09-30 | |` → `| 0 Scaffold | ✅ | <วันที่> | |`; กรอกตาราง "ของจริงที่มีอยู่แล้ว" (Supabase ref, deployer/system address — **address เท่านั้น ไม่ใช่ key**); Changelog เพิ่ม `` `<วันที่>` จบ Phase 0 — scaffold + deploy health ``; "งานถัดไป" → `เขียน plan Phase 1 (DB + Auth + OTP)`

```bash
git add DECISIONS.md PROGRESS.md
git commit -m "docs: complete Phase 0 checkpoint"
git push
```

แล้ว**หยุดรอผู้ใช้ยืนยัน checkpoint** ก่อนเริ่ม Phase 1 (CLAUDE.md: ห้ามข้าม checkpoint); เตือนผู้ใช้ตาม THESIS_MAP Phase 0: เก็บตาราง DECISIONS ไว้ใช้บทที่ 2–3
