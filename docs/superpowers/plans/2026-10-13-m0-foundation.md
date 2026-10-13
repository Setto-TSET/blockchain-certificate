# M0 — ฐานราก (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เปลี่ยน repo จาก UI prototype เป็น monorepo ที่รันได้ — web (React+TS), shared types/messages, contracts (Hardhat), Supabase schema + RLS ที่มี test, CI ที่ตรวจความปลอดภัย — ตาม M0 ใน spec `docs/superpowers/specs/2026-10-13-certchain-mvp-roadmap-design.md`

**Architecture:** pnpm workspace 3 แพ็กเกจ (`apps/web`, `packages/shared`, `contracts`) + โฟลเดอร์ `supabase/` (migrations + pgTAP tests รันบน local Supabase ผ่าน Docker) ฝั่ง client เขียน DB ได้เฉพาะคอลัมน์ที่อนุญาตของตัวเอง (column grants + RLS) ทุกอย่างที่เหลือเขียนผ่าน Edge Function ด้วย service role (ทำใน M1+)

**Tech Stack:** pnpm 10, Node 24 (CI) / 26 (local), Vite + React + TypeScript strict, React Router 7, TanStack Query 5, Tailwind CSS 4, zod 4, Vitest, Supabase CLI 2.x + pgTAP, Hardhat 2 + toolbox 5 (ethers v6), GitHub Actions, gitleaks

## Global Constraints

- TypeScript `strict: true` + `noUncheckedIndexedAccess: true`; ห้าม `any`
- ข้อความ UI ภาษาไทยใช้คำตาม `docs/plan/GLOSSARY.md` เท่านั้น — "ใบรับรอง" (ห้าม "เกียรติบัตร"), "เพิกถอน", "แฟ้มสะสมผลงาน"
- สีใน component ใช้ token จาก `apps/web/src/styles/tokens.css` เท่านั้น (ห้าม hex ตรง); line-height ไทย ≥ 1.65; ตัวอักษรเนื้อความ ≥ 16px
- ห้าม commit `.env` / private key / secret; `service_role` / `sb_secret_` key ห้ามปรากฏใน `apps/web`
- ทุกตารางใน schema `public` ต้องเปิด RLS; client ไม่มีสิทธิ์ insert/update/delete ยกเว้นที่ระบุในแผนนี้
- ฟังก์ชัน `security definer` ต้องมี `set search_path = ''`; ฟังก์ชันสำหรับ service role ต้อง `revoke execute ... from public, anon, authenticated`
- Commit ภาษาอังกฤษแบบ Conventional Commits; ปิดท้ายด้วย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` เมื่อ Claude เป็นคน commit
- `pnpm audit --audit-level high` ต้องผ่าน

**เลื่อนออกจาก M0 โดยตั้งใจ:** shadcn/ui init (→ M1-3 ตอนทำ layout), RPC หน้าโปรไฟล์สาธารณะ `/p/:slug` (→ M3-4), keepalive workflow (→ M4-3), trigger `updated_at` (ไม่ใช้ใน MVP)

---

## File Structure

```
/                                   ← root ของ repo (worktree)
├── CLAUDE.md                       ← ย้ายจาก GLOSSARY/ + ปรับ path
├── package.json                    ← root workspace (scripts รวม, seed deps)
├── pnpm-workspace.yaml
├── .gitignore  .env.example
├── .githooks/pre-commit            ← gitleaks ก่อน commit
├── .github/workflows/ci.yml
├── .github/pull_request_template.md
├── prototype/                      ← UI prototype เดิม (อ้างอิงเท่านั้น ไม่ build)
├── docs/plan/                      ← เอกสารแผนจาก GLOSSARY/
├── docs/api.md                     ← API contract
├── scripts/seed-super-admin.ts
├── packages/shared/                ← error codes, ข้อความไทย, zod schemas (ใช้ร่วม web + Edge)
│   └── src/{errors.ts,messages.ts,schemas.ts,index.ts} + *.test.ts
├── apps/web/                       ← React + TS
│   └── src/{main.tsx,index.css,styles/tokens.css,lib/env.ts,lib/supabase.ts,app/router.tsx,features/public/HomePage.tsx,features/public/NotFoundPage.tsx,test/setup.ts}
├── contracts/                      ← Hardhat
│   └── {hardhat.config.ts,tsconfig.json,scripts/gen-wallets.ts}
└── supabase/
    ├── config.toml
    ├── migrations/20261013000001_profiles.sql
    ├── migrations/20261013000002_institutions_certificates.sql
    ├── migrations/20261013000003_storage.sql
    └── tests/database/{01_profiles,02_core_rls,03_storage}.test.sql
```

---

### Task 1: จัดโครง repo + ย้ายเอกสารแผนเข้า git

**Files:**
- Move: `src/`, `standalone.html` → `prototype/`
- Delete: `index.html`, `package.json`, `package-lock.json`, `vite.config.js` (ของ prototype — ตัดช่องโหว่ `npm audit` 7 รายการทิ้งไปพร้อมกัน)
- Create: `docs/plan/*.md` (คัดลอกจาก `D:\Blockchain Certificate\GLOSSARY\`), `CLAUDE.md`, `.gitignore`, `.env.example`, `prototype/README.md`
- Modify: `docs/plan/DECISIONS.md`, `docs/plan/PROGRESS.md`, `docs/plan/WORKFLOW.md`

**Interfaces:**
- Produces: path เอกสาร `docs/plan/<NAME>.md` ที่ task อื่นและทุก session อ้างถึง; ชื่อ env vars ใน `.env.example` ที่ Task 3, 4, 7 ใช้

- [ ] **Step 1: ย้าย prototype**

```bash
mkdir -p prototype
git mv src prototype/src
git mv standalone.html prototype/standalone.html
git rm -q index.html package.json package-lock.json vite.config.js
```

สร้าง `prototype/README.md`:

```markdown
# UI prototype (อ้างอิงเท่านั้น)

ต้นแบบหน้าจอจาก Claude Design — ใช้ดู layout / ข้อความ / flow ตอนสร้างหน้าใน `apps/web`
ไม่ได้ build และไม่ได้ต่อ backend; ข้อมูลทั้งหมดเป็น mock

เปิดดู: ดับเบิลคลิก `standalone.html` (โหลด React + Babel จาก CDN)

ข้อควรระวังตอนคัดลอกมาใช้: prototype ใช้คำว่า "เกียรติบัตร" — ในแอปจริงต้องใช้ "ใบรับรอง" ตาม `docs/plan/GLOSSARY.md`
```

- [ ] **Step 2: คัดลอกเอกสารแผน**

```bash
mkdir -p docs/plan
cp "D:/Blockchain Certificate/GLOSSARY/"*.md docs/plan/
git mv -f docs/plan/CLAUDE.md CLAUDE.md 2>/dev/null || mv docs/plan/CLAUDE.md CLAUDE.md
ls docs/plan
```

Expected: `DECISIONS.md DESIGN_SYSTEM.md GLOSSARY.md PROGRESS.md PROJECT_PLAN.md README.md THESIS_MAP.md TROUBLESHOOTING.md WORKFLOW.md`

- [ ] **Step 3: แก้ `CLAUDE.md` ให้ชี้ path ใหม่**

ใน `CLAUDE.md` แทนที่ชื่อไฟล์เปล่าทุกตัวด้วย path ใหม่ (`PROGRESS.md` → `docs/plan/PROGRESS.md`, `DECISIONS.md` → `docs/plan/DECISIONS.md`, `TROUBLESHOOTING.md`, `THESIS_MAP.md`, `WORKFLOW.md`, `PROJECT_PLAN.md`, `DESIGN_SYSTEM.md`, `GLOSSARY.md` ทำแบบเดียวกัน):

```bash
sed -i -E 's#`(PROGRESS|DECISIONS|TROUBLESHOOTING|THESIS_MAP|WORKFLOW|PROJECT_PLAN|DESIGN_SYSTEM|GLOSSARY)\.md`#`docs/plan/\1.md`#g' CLAUDE.md
```

จากนั้นแทนที่หัวข้อ `## ⚠️ เริ่มทุก session ด้วย 3 ขั้นนี้` ทั้งบล็อก (ถึงก่อน `จบ Phase:`) ด้วย:

```markdown
## ⚠️ เริ่มทุก session ด้วยขั้นนี้
1. `git fetch --all` → ดู commit / PR ใหม่ของเพื่อนตั้งแต่ session ก่อน (`git log --oneline HEAD..origin/main`, `gh pr list`)
2. Review โค้ดของเพื่อนตาม checklist ความปลอดภัยใน `docs/superpowers/specs/2026-10-13-certchain-mvp-roadmap-design.md` §5 — เน้น RLS, Edge Function, การเรียกผ่าน `services/`, คำตาม GLOSSARY
3. อ่าน `docs/plan/PROGRESS.md` → อัปเดตงานที่เพื่อนทำเสร็จ / กำลังทำ แล้วเลือกงานถัดไปที่ยังไม่มีเจ้าของ
4. อ่าน `docs/plan/DECISIONS.md` → ข้อที่ตัดสินแล้ว **ห้ามถามซ้ำ**
5. ถ้ากำลังจะดีบัก เปิด `docs/plan/TROUBLESHOOTING.md` ก่อน

ไทม์ไลน์และ scope ยึด `docs/superpowers/specs/2026-10-13-certchain-mvp-roadmap-design.md` (MVP ถึง 16 พ.ย. 2569)
```

และในบรรทัด `React+TS (ยืนยัน) | Supabase | ...` เติมท้ายว่า ` | โครง: apps/web, packages/shared, contracts, supabase/ | prototype/ = UI อ้างอิงเท่านั้น`

- [ ] **Step 4: แทนที่ `docs/plan/PROGRESS.md` ทั้งไฟล์**

```markdown
# PROGRESS.md — สถานะโปรเจกต์ CertChain

> อ่านไฟล์นี้ทุก session (หลัง `git fetch`) และอัปเดตทุกครั้งที่ merge งาน
> เจ้าของ: 🅰 = ผู้ใช้, 🅵 = เพื่อน (frontend) — จองงานโดยใส่ชื่อในคอลัมน์ "เจ้าของ" ก่อนเริ่ม
> Backlog/ชั่วโมงอ้างอิง spec: `docs/superpowers/specs/2026-10-13-certchain-mvp-roadmap-design.md` §4

อัปเดตล่าสุด: `2026-10-13` โดย: Claude Code (Opus 5.5)

## 🎯 สถานะปัจจุบัน
- **Milestone:** M0 — ฐานราก (13–18 ต.ค.)
- **กำลังทำ:** M0 ตามแผน `docs/superpowers/plans/2026-10-13-m0-foundation.md`
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 📋 Backlog MVP
(⬜ ยังไม่ทำ / 🔄 กำลังทำ / 👀 รอ review / ✅ merge แล้ว)

| # | งาน | ชม. | 🅵? | เจ้าของ | สถานะ | PR |
|---|---|---|---|---|---|---|
| M0-1 | ย้ายเอกสาร, ตัด prototype deps, DECISIONS/PROGRESS | 2 | | 🅰 | 🔄 | |
| M0-2 | เตรียมบัญชี + Sepolia ETH | 2 | | 🅰 | ⬜ | |
| M0-3 | Monorepo + apps/web + contracts + CI | 5 | 🅵 (web) | 🅰 | ⬜ | |
| M0-4 | Migrations + RLS + seed super_admin + test | 8 | | 🅰 | ⬜ | |
| M0-5 | API contract + packages/shared | 3 | | 🅰 | ⬜ | |
| M1-1 | Contract + test ≥90% + deploy Sepolia | 8 | | | ⬜ | |
| M1-2 | Edge `_shared/` | 5 | | | ⬜ | |
| M1-3 | Auth config + หน้า register/OTP/login 2 ขั้น/guard/layout | 7 | 🅵 | | ⬜ | |
| M2-1 | create-wallet | 2 | | | ⬜ | |
| M2-2 | render-certificate (template ตายตัว) | 5 | | | ⬜ | |
| M2-3 | issue-certificate + retry | 7 | | | ⬜ | |
| M2-4 | revoke-certificate | 2 | | | ⬜ | |
| M2-5 | verify-certificate | 3 | | | ⬜ | |
| M2-6 | demo-e2e.sh | 1 | | | ⬜ | |
| M3-1 | register/approve-institution + หน้าแอดมิน | 5 | 🅵 (UI) | | ⬜ | |
| M3-2 | หน้าสถาบัน ออกใบ/รายการ/เพิกถอน + reauth | 6 | 🅵 | | ⬜ | |
| M3-3 | หน้า /verify + /verify/:id | 3 | 🅵 | | ⬜ | |
| M3-4 | /me + /p/:slug + ค้นหา | 7 | 🅵 | | ⬜ | |
| M3-5 | log-login + rate limit login | 2 | | | ⬜ | |
| M4-1 | Playwright e2e | 3 | | | ⬜ | |
| M4-2 | Security checklist + แก้ | 5 | | | ⬜ | |
| M4-3 | Prod deploy + headers + keepalive | 3 | | | ⬜ | |
| M4-4 | Demo script + วิดีโอสำรอง | 2 | | | ⬜ | |
| M4-5 | PROGRESS/THESIS_MAP + ภาพหน้าจอ | 1 | | | ⬜ | |

## 🚧 ติดอยู่ / รอผู้ใช้
| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| — | — | — |

## 📦 ของจริงที่มีอยู่แล้ว (อย่าสร้างซ้ำ)
| ของ | ค่า/ตำแหน่ง |
|---|---|
| Repo | https://github.com/Setto-TSET/blockchain-certificate |
| Supabase project (dev) | `<ref>` |
| Contract address (Sepolia) | `<0x...>` |
| System wallet address | `<0x...>` |
| Deployer address | `<0x...>` |

## 🧾 เลื่อนไปหลัง 16 พ.ย. (ลำดับตาม spec §3)
claim flow → reconcile cron → อีเมลแจ้งเตือน → admin users + เอกสารหลักฐานสถาบัน → การทดลองสำหรับเล่ม → batch CSV → template editor → realtime + settings → log center → TOTP / wallet เสียเงิน / ClamAV

## Changelog (ใหม่อยู่บน)
- `2026-10-13` วาง spec MVP roadmap + แผน M0; ย้ายเอกสารเข้า `docs/plan/`, prototype → `prototype/`
```

- [ ] **Step 5: เติม `docs/plan/DECISIONS.md`**

แทนที่ตาราง "ชุดคำถามเริ่มต้น" ด้วย:

```markdown
| # | เรื่อง | เลือก | เหตุผล | วันที่ |
|---|---|---|---|---|
| 1 | โมเดล login | รหัสผ่าน + OTP อีเมล (บังคับ 2 ขั้นสำหรับสถาบัน/ผู้มีสิทธิ์ออกใบรับรอง/แอดมิน) | คุ้นเคยกว่า passwordless | 2026-10-13 |
| 2 | ผู้ส่งอีเมล | Resend | free 3,000 ฉบับ/เดือน, ตั้งเป็น SMTP ของ Supabase ได้ | 2026-10-13 |
| 3 | Wallet model | custodial (system wallet ส่ง tx + จ่าย gas) | ผู้ใช้ไม่ต้องมี MetaMask | 2026-10-13 |
| 4 | `issueBatch` ใน contract | มี (UI batch เลื่อนไปหลัง 16 พ.ย.) | ใช้ทดลอง gas ในเล่ม | 2026-10-13 |
| 5 | `expires_at` บนเชน | ไม่เก็บ (DB + PDF) | ลด gas, ไม่จำเป็นต่อการตรวจสอบ | 2026-10-13 |
| 6 | Rate limit | ตาราง Postgres (`rate_limits`) | ไม่เพิ่ม service | 2026-10-13 |
| 7 | Hosting web | Vercel | free tier, preview URL ต่อ PR | 2026-10-13 |
| 8 | Chain | Sepolia | testnet หลักของ Ethereum, faucet หาง่าย | 2026-10-13 |
| 9 | Virus scan | magic bytes + MIME + ขนาด (ClamAV หลัง 16 พ.ย.) | พอสำหรับ MVP | 2026-10-13 |
```

แทนที่แถว `| D-001 | | | | | |` ของตาราง "การตัดสินใจระหว่างทาง" ด้วย:

```markdown
| D-001 | 2026-10-13 | ไทม์ไลน์/scope | MVP บางพอดี 100 ชม. ถึง 16 พ.ย. 2569, ผู้ใช้คนเดียว (เพื่อน = โบนัส), fullstack ทีละฟีเจอร์ | แผนเต็ม ~200 ชม. ไม่ทัน | WORKFLOW (ไทม์ไลน์), spec 2026-10-13 |
| D-002 | 2026-10-13 | Prototype | ย้ายไป `prototype/` ใช้อ้างอิง UI เท่านั้น, สร้าง `apps/web` ใหม่ | ต่อยอด class component เดียว — ต้องรื้ออยู่ดี | §4 |
| D-003 | 2026-10-13 | สิทธิ์เขียนของ client | client เขียนได้เฉพาะคอลัมน์ที่อนุญาตของ profile ตัวเอง, ที่อยู่ใน profile_private, portfolio_items ของตัวเอง, ข้อมูลทั่วไปของสถาบัน (inst admin) — นอกนั้นผ่าน Edge Function | แผนเดิมมี policy "staff all"/"inst admin update" ทั้งแถว → แอดมินสถาบันตั้ง `status='approved'` เองได้ | §5 |
| D-004 | 2026-10-13 | ข้อมูลส่วนตัว | ย้าย `email`, `address` ไป `profile_private` (อ่านได้เฉพาะเจ้าของ) | profiles อ่านได้สาธารณะ → อีเมลรั่ว | §5 |
| D-005 | 2026-10-13 | role ตอนสมัคร | trigger รับ role จาก metadata เฉพาะ learner/educator/institution_admin อื่น ๆ → learner | ป้องกันสมัครเป็น super_admin เอง | §5, §10.2 |
| D-006 | 2026-10-13 | กันแก้ role | ใช้ column grant (ไม่ grant update คอลัมน์ `role`) แทน trigger `prevent_role_change` | native, ครอบคลุม `is_active` ด้วย | §10.2 |
| D-007 | 2026-10-13 | Hash ซ้ำ | `certificates.doc_hash` เป็น unique constraint | บังคับที่ DB ไม่พึ่งโค้ด | §10.3 |
| D-008 | 2026-10-13 | Bucket portfolio | private + signed URL (แผนเดิม public read) | ผู้ใช้ตั้งความเป็นส่วนตัวได้จริง | §5 Storage |
| D-009 | 2026-10-13 | เวอร์ชันเครื่องมือ | React Router 7, Tailwind 4 (`@theme` ใน CSS แทน tailwind.config.js), zod 4, Hardhat 2 + toolbox 5, Node 24 ใน CI | เวอร์ชันปัจจุบัน; Hardhat 2 ตรงกับโค้ดอ้างอิง §15.2 | §2, §15 |
| D-010 | 2026-10-13 | ฟังก์ชัน service | `reserve_nonce`, `check_rate_limit` revoke execute จาก anon/authenticated | ไม่งั้นใครก็เรียกผ่าน RPC แล้วเลื่อน nonce/ปั่น rate limit ได้ | §15.4 |
```

- [ ] **Step 6: หมายเหตุบนสุดของ `docs/plan/WORKFLOW.md`**

แทรกหลังบรรทัดหัวเรื่อง (บรรทัดที่ 1):

```markdown

> **อัปเดต 2026-10-13:** ไทม์ไลน์และ scope ปัจจุบันยึด `docs/superpowers/specs/2026-10-13-certchain-mvp-roadmap-design.md` (milestone M0–M4 ถึง 16 พ.ย. 2569) — Phase ด้านล่างยังใช้อ้างอิงรายละเอียดงาน คำสั่ง และเกณฑ์ผ่านได้ตามเดิม
```

- [ ] **Step 7: `.gitignore` และ `.env.example`**

`.gitignore` (แทนทั้งไฟล์):

```gitignore
node_modules
dist
dist-ssr
coverage
*.local
.vite
.DS_Store
# secrets
.env
.env.*
!.env.example
# supabase
supabase/.branches
supabase/.temp
# hardhat
contracts/artifacts
contracts/cache
contracts/typechain-types
```

`.env.example` (ทุกค่าว่าง — ค่าจริงอยู่ใน `.env` ที่ ignore แล้ว):

```dotenv
# ===== web (apps/web — ต้องขึ้นต้น VITE_ และห้ามใส่ secret) =====
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_CONTRACT_ADDRESS=
VITE_CHAIN_EXPLORER=https://sepolia.etherscan.io
VITE_IPFS_GATEWAY=https://gateway.pinata.cloud/ipfs
VITE_TURNSTILE_SITE_KEY=

# ===== supabase functions (ตั้งด้วย `supabase secrets set` — ห้ามใส่ใน VITE_*) =====
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SEPOLIA_RPC_URL=
SYSTEM_WALLET_PRIVATE_KEY=
CONTRACT_ADDRESS=
PINATA_JWT=
WALLET_ENC_KEY=            # 32 bytes hex — สร้างด้วย: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
WALLET_PROVIDER=local_aes
RESEND_API_KEY=
TURNSTILE_SECRET_KEY=
SCAN_PROVIDER=basic
EMAIL_FROM=CertChain <onboarding@resend.dev>
APP_URL=http://localhost:5173

# ===== hardhat =====
DEPLOYER_PRIVATE_KEY=
ETHERSCAN_API_KEY=
```

- [ ] **Step 8: ตรวจว่าไม่มี secret และ commit**

```bash
git add -A
git status --short
git ls-files | grep -iE '(^|/)\.env$|\.env\.(local|prod)' ; echo "exit=$? (ต้องเป็น 1 = ไม่พบ)"
git commit -m "chore: move prototype aside and import planning docs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected: `exit=1 (ต้องเป็น 1 = ไม่พบ)`; status แสดง rename ไป `prototype/` และไฟล์ใหม่ใน `docs/plan/`

---

### Task 2: pnpm workspace + `packages/shared` (error codes, ข้อความไทย, zod schemas) + `docs/api.md`

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/errors.ts`, `packages/shared/src/messages.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/src/messages.test.ts`, `packages/shared/src/schemas.test.ts`
- Create: `docs/api.md`

**Interfaces:**
- Produces (import จาก `@certchain/shared`):
  - `ERROR_CODES: readonly [...]`, `type ErrorCode`
  - `type Msg = { title: string; detail: string; action?: string }`, `MESSAGES: Record<ErrorCode, Msg>`, `msgOf(code?: string): Msg`
  - zod schemas: `issueCertificateInput`, `revokeCertificateInput`, `verifyCertificateInput`, `registerInstitutionInput`, `approveInstitutionInput`, `retryChainTxInput`, `errorResponse` + `type XxxInput = z.infer<...>`
- Edge Functions (Deno, M1+) import ด้วย relative path `../../../packages/shared/src/index.ts` + import map `"zod": "npm:zod@^4"`

- [ ] **Step 1: root workspace**

`package.json`:

```json
{
  "name": "certchain",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.34.6",
  "scripts": {
    "prepare": "git config core.hooksPath .githooks",
    "lint": "pnpm -r run lint",
    "typecheck": "pnpm -r run typecheck",
    "test": "pnpm -r run test",
    "db:start": "supabase start",
    "db:test": "supabase test db",
    "db:reset": "supabase db reset"
  },
  "devDependencies": {}
}
```

`pnpm-workspace.yaml`:

```yaml
packages:
  - apps/*
  - packages/*
  - contracts
```

- [ ] **Step 2: สร้างแพ็กเกจ shared**

`packages/shared/package.json`:

```json
{
  "name": "@certchain/shared",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  }
}
```

```bash
pnpm -C packages/shared add zod@^4
pnpm -C packages/shared add -D vitest typescript
```

`packages/shared/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: เขียน test ของข้อความก่อน**

`packages/shared/src/messages.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from './errors.ts';
import { MESSAGES, msgOf } from './messages.ts';

describe('MESSAGES', () => {
  it('has a Thai title and detail for every error code', () => {
    for (const code of ERROR_CODES) {
      expect(MESSAGES[code].title.length, code).toBeGreaterThan(0);
      expect(MESSAGES[code].detail.length, code).toBeGreaterThan(0);
    }
  });

  it('uses GLOSSARY terms only (no "เกียรติบัตร")', () => {
    const all = JSON.stringify(MESSAGES);
    expect(all).not.toContain('เกียรติบัตร');
  });

  it('never leaks technical words to users', () => {
    const all = JSON.stringify(MESSAGES).toLowerCase();
    for (const word of ['exception', 'stack', 'sql', 'jwt', 'rpc', 'null']) {
      expect(all, word).not.toContain(word);
    }
  });
});

describe('msgOf', () => {
  it('returns the catalog message for a known code', () => {
    expect(msgOf('rate_limited').title).toBe('ทำรายการถี่เกินไป');
  });

  it('falls back to a generic message that shows the code', () => {
    const m = msgOf('weird_code');
    expect(m.title).toBe('เกิดข้อผิดพลาด');
    expect(m.detail).toContain('weird_code');
  });

  it('handles undefined', () => {
    expect(msgOf(undefined).detail).toContain('unknown');
  });
});
```

- [ ] **Step 4: รันให้ fail**

Run: `pnpm -C packages/shared test`
Expected: FAIL — `Failed to resolve import "./errors.ts"`

- [ ] **Step 5: เขียน `errors.ts` และ `messages.ts`**

`packages/shared/src/errors.ts`:

```ts
// Every error code an Edge Function may return as `{ error: code }`.
// Adding a code here forces a matching Thai message in messages.ts (type-checked).
export const ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'invalid_input',
  'not_found',
  'rate_limited',
  'captcha_failed',
  'reauth_required',
  'otp_invalid',
  'file_too_large',
  'file_type_not_allowed',
  'magic_bytes_mismatch',
  'issuer_not_approved',
  'institution_already_registered',
  'recipient_not_found',
  'duplicate_document',
  'already_revoked',
  'chain_tx_failed',
  'network_error',
  'internal_error',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
```

`packages/shared/src/messages.ts`:

```ts
import type { ErrorCode } from './errors.ts';

export type Msg = { title: string; detail: string; action?: string };

// User-facing copy per PROJECT_PLAN §8.1 / §15.14, terms per GLOSSARY.md.
export const MESSAGES: Record<ErrorCode, Msg> = {
  unauthorized: { title: 'กรุณาเข้าสู่ระบบ', detail: 'การทำรายการนี้ต้องเข้าสู่ระบบก่อน', action: 'เข้าสู่ระบบแล้วลองอีกครั้ง' },
  forbidden: { title: 'คุณไม่มีสิทธิ์ทำรายการนี้', detail: 'บัญชีของคุณไม่ได้รับสิทธิ์สำหรับการทำรายการนี้', action: 'ติดต่อผู้ดูแลสถาบันหากคิดว่าควรมีสิทธิ์' },
  invalid_input: { title: 'ข้อมูลไม่ถูกต้อง', detail: 'มีบางช่องที่กรอกไม่ครบหรือรูปแบบไม่ถูกต้อง', action: 'ตรวจสอบช่องที่มีเครื่องหมายแจ้งเตือนแล้วลองอีกครั้ง' },
  not_found: { title: 'ไม่พบข้อมูล', detail: 'ไม่พบรายการที่ต้องการ อาจถูกลบหรือลิงก์ไม่ถูกต้อง' },
  rate_limited: { title: 'ทำรายการถี่เกินไป', detail: 'เพื่อความปลอดภัย ระบบพักการทำรายการชั่วคราว', action: 'รอประมาณ 15 นาทีแล้วลองใหม่' },
  captcha_failed: { title: 'ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ', detail: 'ระบบตรวจสอบความปลอดภัยไม่ผ่าน', action: 'รีเฟรชหน้าแล้วลองอีกครั้ง' },
  reauth_required: { title: 'กรุณายืนยันตัวตนอีกครั้ง', detail: 'การทำรายการสำคัญต้องยืนยันด้วยรหัสที่ส่งไปยังอีเมลของคุณ', action: 'กดปุ่มด้านล่างเพื่อรับรหัสยืนยัน' },
  otp_invalid: { title: 'รหัสยืนยันไม่ถูกต้อง', detail: 'รหัส 6 หลักที่กรอกไม่ตรงหรือหมดอายุแล้ว', action: 'ตรวจสอบอีเมลล่าสุด หรือกด "ส่งรหัสอีกครั้ง"' },
  file_too_large: { title: 'ไฟล์ใหญ่เกินไป', detail: 'ไฟล์ต้องมีขนาดไม่เกิน 10 MB', action: 'ลดขนาดไฟล์หรือเลือกไฟล์อื่น แล้วลองอีกครั้ง' },
  file_type_not_allowed: { title: 'ชนิดไฟล์นี้ไม่รองรับ', detail: 'รองรับเฉพาะไฟล์ PDF และรูปภาพ (PNG, JPG)', action: 'แปลงไฟล์เป็นชนิดที่รองรับก่อนอัปโหลด' },
  magic_bytes_mismatch: { title: 'ไฟล์ไม่ตรงกับชนิดที่ระบุ', detail: 'เนื้อหาภายในไฟล์ไม่ใช่ชนิดเดียวกับนามสกุลไฟล์ จึงไม่ปลอดภัยที่จะรับไว้', action: 'บันทึกไฟล์ใหม่จากโปรแกรมต้นทาง แล้วอัปโหลดอีกครั้ง' },
  issuer_not_approved: { title: 'สถาบันยังไม่พร้อมออกใบรับรอง', detail: 'บัญชีสถาบันยังไม่ผ่านการอนุมัติ หรือถูกระงับอยู่', action: 'ตรวจสอบสถานะได้ที่หน้า "ข้อมูลสถาบัน"' },
  institution_already_registered: { title: 'คุณลงทะเบียนสถาบันไว้แล้ว', detail: 'บัญชีนี้มีคำขอลงทะเบียนสถาบันอยู่แล้ว', action: 'ดูสถานะคำขอได้ที่หน้า "ข้อมูลสถาบัน"' },
  recipient_not_found: { title: 'ไม่พบบัญชีผู้รับ', detail: 'ยังไม่มีบัญชีที่ใช้อีเมลนี้ในระบบ', action: 'ให้ผู้รับสมัครสมาชิกด้วยอีเมลนี้ก่อน แล้วออกใบรับรองอีกครั้ง' },
  duplicate_document: { title: 'เอกสารนี้ถูกออกไปแล้ว', detail: 'มีใบรับรองที่เนื้อหาตรงกันทุกประการอยู่ในระบบแล้ว', action: 'ตรวจสอบรายการที่เคยออก หรือแก้ไขเนื้อหาให้ต่างจากเดิม' },
  already_revoked: { title: 'ใบรับรองนี้ถูกเพิกถอนแล้ว', detail: 'ไม่สามารถเพิกถอนซ้ำได้' },
  chain_tx_failed: { title: 'บันทึกลงบล็อกเชนไม่สำเร็จ', detail: 'เกิดปัญหาชั่วคราวระหว่างบันทึกข้อมูล', action: 'กด "ลองอีกครั้ง" ที่รายการใบรับรอง ไม่ต้องออกใบซ้ำ' },
  network_error: { title: 'เชื่อมต่อไม่สำเร็จ', detail: 'อินเทอร์เน็ตอาจขัดข้องชั่วคราว', action: 'ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง' },
  internal_error: { title: 'เกิดข้อผิดพลาด', detail: 'ระบบขัดข้องชั่วคราว', action: 'ลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ' },
};

export function msgOf(code?: string): Msg {
  if (code && code in MESSAGES) return MESSAGES[code as ErrorCode];
  return {
    title: 'เกิดข้อผิดพลาด',
    detail: `กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ (รหัส: ${code ?? 'unknown'})`,
  };
}
```

- [ ] **Step 6: เขียน test ของ schemas**

`packages/shared/src/schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  approveInstitutionInput,
  errorResponse,
  issueCertificateInput,
  registerInstitutionInput,
  revokeCertificateInput,
  verifyCertificateInput,
} from './schemas.ts';

const uuid = '3f1c2a4e-8b7d-4c1a-9e2f-5a6b7c8d9e0f';
const hash = 'a'.repeat(64);

describe('issueCertificateInput', () => {
  const ok = { institutionId: uuid, recipientEmail: 'a@b.co', activityName: 'อบรม', idempotencyKey: uuid };
  it('accepts a valid payload', () => expect(issueCertificateInput.safeParse(ok).success).toBe(true));
  it('rejects a bad email', () =>
    expect(issueCertificateInput.safeParse({ ...ok, recipientEmail: 'nope' }).success).toBe(false));
  it('rejects an empty activity name after trim', () =>
    expect(issueCertificateInput.safeParse({ ...ok, activityName: '   ' }).success).toBe(false));
  it('rejects unknown keys', () =>
    expect(issueCertificateInput.safeParse({ ...ok, status: 'verified' }).success).toBe(false));
});

describe('revokeCertificateInput', () => {
  it('requires a reason', () =>
    expect(revokeCertificateInput.safeParse({ certificateId: uuid, reason: '' }).success).toBe(false));
});

describe('verifyCertificateInput', () => {
  it('accepts a lowercase sha256 hash', () =>
    expect(verifyCertificateInput.safeParse({ docHash: hash, turnstileToken: 't' }).success).toBe(true));
  it('accepts a certificate id', () =>
    expect(verifyCertificateInput.safeParse({ certificateId: uuid, turnstileToken: 't' }).success).toBe(true));
  it('rejects a short hash', () =>
    expect(verifyCertificateInput.safeParse({ docHash: 'abc', turnstileToken: 't' }).success).toBe(false));
  it('requires a turnstile token', () =>
    expect(verifyCertificateInput.safeParse({ docHash: hash }).success).toBe(false));
});

describe('registerInstitutionInput', () => {
  const ok = { name: 'มทร.ล้านนา ตาก', address: 'ตาก', contactEmail: 'x@y.ac.th' };
  it('accepts without website', () => expect(registerInstitutionInput.safeParse(ok).success).toBe(true));
  it('accepts an https website', () =>
    expect(registerInstitutionInput.safeParse({ ...ok, website: 'https://rmutl.ac.th' }).success).toBe(true));
  it('rejects a javascript: website (XSS)', () =>
    expect(registerInstitutionInput.safeParse({ ...ok, website: 'javascript:alert(1)' }).success).toBe(false));
});

describe('approveInstitutionInput', () => {
  it('only allows approve or reject', () =>
    expect(approveInstitutionInput.safeParse({ institutionId: uuid, decision: 'maybe' }).success).toBe(false));
});

describe('errorResponse', () => {
  it('only allows known codes', () => {
    expect(errorResponse.safeParse({ error: 'forbidden' }).success).toBe(true);
    expect(errorResponse.safeParse({ error: 'stack trace here' }).success).toBe(false);
  });
});
```

- [ ] **Step 7: รันให้ fail**

Run: `pnpm -C packages/shared test`
Expected: messages tests PASS, schemas tests FAIL — `Failed to resolve import "./schemas.ts"`

- [ ] **Step 8: เขียน `schemas.ts` และ `index.ts`**

`packages/shared/src/schemas.ts`:

```ts
import { z } from 'zod';
import { ERROR_CODES } from './errors.ts';

// Request bodies of MVP Edge Functions. `.strict()` rejects unknown keys so a
// client can never smuggle fields like `status` or `role` into a write.
const text = (max: number) => z.string().trim().min(1).max(max);

export const issueCertificateInput = z
  .object({
    institutionId: z.uuid(),
    recipientEmail: z.email(),
    activityName: text(200),
    description: z.string().trim().max(1000).optional(),
    expiresAt: z.iso.datetime().optional(),
    idempotencyKey: z.uuid(),
  })
  .strict();

export const revokeCertificateInput = z
  .object({ certificateId: z.uuid(), reason: text(500) })
  .strict();

export const verifyCertificateInput = z.union([
  z.object({ docHash: z.string().regex(/^[0-9a-f]{64}$/), turnstileToken: z.string().min(1) }).strict(),
  z.object({ certificateId: z.uuid(), turnstileToken: z.string().min(1) }).strict(),
]);

export const registerInstitutionInput = z
  .object({
    name: text(200),
    address: text(500),
    contactEmail: z.email(),
    website: z.url({ protocol: /^https?$/ }).optional(),
  })
  .strict();

export const approveInstitutionInput = z
  .object({
    institutionId: z.uuid(),
    decision: z.enum(['approve', 'reject']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const retryChainTxInput = z.object({ chainTxId: z.uuid() }).strict();

export const errorResponse = z.object({ error: z.enum(ERROR_CODES) });

export type IssueCertificateInput = z.infer<typeof issueCertificateInput>;
export type RevokeCertificateInput = z.infer<typeof revokeCertificateInput>;
export type VerifyCertificateInput = z.infer<typeof verifyCertificateInput>;
export type RegisterInstitutionInput = z.infer<typeof registerInstitutionInput>;
export type ApproveInstitutionInput = z.infer<typeof approveInstitutionInput>;
export type RetryChainTxInput = z.infer<typeof retryChainTxInput>;
export type ErrorResponse = z.infer<typeof errorResponse>;
```

`packages/shared/src/index.ts`:

```ts
export * from './errors.ts';
export * from './messages.ts';
export * from './schemas.ts';
```

- [ ] **Step 9: รันให้ผ่าน + typecheck**

Run: `pnpm -C packages/shared test && pnpm -C packages/shared typecheck`
Expected: ทุก test PASS, tsc ไม่มี error
(ถ้า test `javascript:` fail แปลว่า zod เวอร์ชันที่ติดตั้งไม่รองรับ option `protocol` → เปลี่ยนเป็น `z.url().refine((u) => /^https?:\/\//.test(u))` แล้วรันใหม่)

- [ ] **Step 10: เขียน `docs/api.md`**

```markdown
# API contract — Edge Functions (MVP)

แหล่งความจริงของ input คือ zod schema ใน `packages/shared/src/schemas.ts` — เอกสารนี้สรุปให้อ่านง่าย ถ้าไม่ตรงกัน ให้ยึด schema แล้วแก้ไฟล์นี้
เปลี่ยน contract ได้เฉพาะผ่าน PR ที่อีกฝ่าย approve

## กติการ่วม
- Request: `POST` JSON, header `Authorization: Bearer <access_token>` (ยกเว้น public)
- Response สำเร็จ: `200` + JSON ตามตาราง
- Response ผิดพลาด: status ตามตาราง + `{ "error": "<ErrorCode>" }` เท่านั้น (รายการ code: `packages/shared/src/errors.ts`, ข้อความไทย: `messages.ts`)
- 400 `invalid_input` · 401 `unauthorized` · 403 `forbidden` / `reauth_required` · 404 `not_found` · 409 `duplicate_document` / `already_revoked` / `institution_already_registered` · 429 `rate_limited` · 500 `internal_error` / `chain_tx_failed`
- CORS: อนุญาตเฉพาะ `APP_URL`
- Reauth: ฟังก์ชันที่ระบุ ✅ ต้องมี reauthentication ภายใน 5 นาที มิฉะนั้นตอบ 403 `reauth_required`

## ฟังก์ชัน

| Function | ใครเรียกได้ | Reauth | Input (schema) | Output |
|---|---|---|---|---|
| `create-wallet` | ผู้ใช้ที่ login (idempotent) | | — | `{ address }` |
| `register-institution` | `institution_admin` ที่ยังไม่มีสถาบัน | | `registerInstitutionInput` | `{ institutionId }` |
| `approve-institution` | `platform_admin`, `super_admin` | ✅ | `approveInstitutionInput` | `{ status }` |
| `issue-certificate` | `can_issue(institutionId)` + สถาบัน approved | ✅ | `issueCertificateInput` | `{ certificateId, status, txHash? }` |
| `retry-chain-tx` | ผู้ออกใบ / inst admin ของใบนั้น | | `retryChainTxInput` | `{ status, txHash? }` |
| `revoke-certificate` | ผู้ออกใบ / inst admin ของใบนั้น | ✅ | `revokeCertificateInput` | `{ status, txHash }` |
| `verify-certificate` | ทุกคน (public, 30 req/นาที/IP, Turnstile) | | `verifyCertificateInput` | `{ result: 'verified' \| 'revoked' \| 'expired' \| 'unverified', certificate? }` |
| `log-login` | ระบบเรียกหลัง login (สำเร็จ/ล้มเหลว) | | `{ email, success }` | `{ ok: true }` |

`certificate` ใน output ของ verify มีเฉพาะ: `activityName`, `institutionName`, `recipientName`, `issuedAt`, `expiresAt`, `revokedAt`, `revokeReason`, `txHashIssue`, `txHashRevoke`, `ipfsCid` — ไม่มีอีเมลหรือ id ผู้ใช้
```

- [ ] **Step 11: Commit**

```bash
pnpm install
git add package.json pnpm-workspace.yaml pnpm-lock.yaml packages docs/api.md
git commit -m "feat(shared): add error codes, Thai messages, zod schemas and API contract

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `apps/web` — Vite + React + TS strict + Router + Query + Tailwind 4 + tokens

**Files:**
- Create (จาก template แล้วแก้): `apps/web/package.json`, `apps/web/index.html`, `apps/web/vite.config.ts`, `apps/web/tsconfig.app.json`
- Create: `apps/web/src/main.tsx`, `apps/web/src/index.css`, `apps/web/src/styles/tokens.css`, `apps/web/src/lib/env.ts`, `apps/web/src/lib/supabase.ts`, `apps/web/src/app/router.tsx`, `apps/web/src/features/public/HomePage.tsx`, `apps/web/src/features/public/NotFoundPage.tsx`, `apps/web/src/test/setup.ts`
- Delete: `apps/web/src/App.tsx`, `apps/web/src/App.css`, `apps/web/src/assets/`, `apps/web/public/vite.svg`
- Test: `apps/web/src/lib/env.test.ts`, `apps/web/src/app/router.test.tsx`

**Interfaces:**
- Consumes: env names `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Task 1)
- Produces: `parseEnv(raw: Record<string, unknown>): { supabaseUrl: string; supabaseAnonKey: string }` (`lib/env.ts`), `supabase` (SupabaseClient, `lib/supabase.ts` — parse env ตอน import), `routes: RouteObject[]`, CSS tokens `--paper --surface --surface-sunk --ink --ink-soft --muted --rule --seal --void --amber --focus` + Tailwind colors `paper surface surface-sunk ink ink-soft muted rule seal void amber focus`

- [ ] **Step 1: สร้างจาก template + ติดตั้ง deps**

```bash
pnpm create vite@latest apps/web --template react-ts
```
(ถ้าถาม "install and start now?" ให้ตอบ No)

```bash
pnpm -C apps/web add @supabase/supabase-js @tanstack/react-query react-router zod@^4 @certchain/shared@workspace:* @fontsource/ibm-plex-sans-thai @fontsource/anuphan @fontsource/ibm-plex-mono
pnpm -C apps/web add -D tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/jest-dom
rm -rf apps/web/src/App.tsx apps/web/src/App.css apps/web/src/assets apps/web/public/vite.svg
```

- [ ] **Step 2: scripts + TS strict**

ใน `apps/web/package.json` ส่วน `"scripts"` ให้เป็น:

```json
"scripts": {
  "dev": "vite",
  "build": "tsc -b && vite build",
  "preview": "vite preview",
  "lint": "eslint .",
  "typecheck": "tsc -b",
  "test": "vitest run"
}
```

ใน `apps/web/tsconfig.app.json` ส่วน `compilerOptions` ตรวจว่ามี `"strict": true` และเพิ่ม:

```json
"noUncheckedIndexedAccess": true,
"types": ["vitest/globals", "@testing-library/jest-dom"]
```

`apps/web/vite.config.ts`:

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts' },
});
```

`apps/web/src/test/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

`apps/web/index.html` — เปลี่ยน `<html lang="en">` เป็น `<html lang="th">`, `<title>` เป็น `CertChain`, ลบบรรทัด `<link rel="icon" ... vite.svg>`

- [ ] **Step 3: เขียน test ของ env ก่อน**

`apps/web/src/lib/env.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const fakeJwt = (role: string) =>
  `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`;

describe('parseEnv', () => {
  it('accepts a URL and a publishable key', () => {
    expect(parseEnv({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' }))
      .toEqual({ supabaseUrl: 'http://127.0.0.1:54321', supabaseAnonKey: 'sb_publishable_abc' });
  });

  it('accepts a legacy anon JWT', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: fakeJwt('anon') })).not.toThrow();
  });

  it('throws when the URL is missing', () => {
    expect(() => parseEnv({ VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' })).toThrow();
  });

  it('refuses a secret key (sb_secret_)', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_secret_abc' }))
      .toThrow(/secret/i);
  });

  it('refuses a service_role JWT', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: fakeJwt('service_role') }))
      .toThrow(/secret/i);
  });
});
```

- [ ] **Step 4: รันให้ fail**

Run: `pnpm -C apps/web test`
Expected: FAIL — `Failed to resolve import "./env"`

- [ ] **Step 5: เขียน `env.ts` + `supabase.ts`**

`apps/web/src/lib/env.ts`:

```ts
import { z } from 'zod';

const schema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(1),
});

// A key that can bypass RLS must never ship in the browser bundle.
function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown };
    return json.role === 'service_role';
  } catch {
    return false;
  }
}

export function parseEnv(raw: Record<string, unknown>) {
  const e = schema.parse(raw);
  if (isSecretKey(e.VITE_SUPABASE_ANON_KEY)) {
    throw new Error('VITE_SUPABASE_ANON_KEY is a secret key — use the anon/publishable key');
  }
  return { supabaseUrl: e.VITE_SUPABASE_URL, supabaseAnonKey: e.VITE_SUPABASE_ANON_KEY };
}
```
(ไม่ parse ตอน import — ไม่งั้น test ที่ import ไฟล์นี้จะพังเพราะไม่มี env)

`apps/web/src/lib/supabase.ts`:

```ts
import { createClient } from '@supabase/supabase-js';
import { parseEnv } from './env';

const env = parseEnv(import.meta.env);

// Only `services/` may import this (CLAUDE.md: components never call supabase directly).
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey);
```

- [ ] **Step 6: รัน env test ให้ผ่าน**

Run: `pnpm -C apps/web test`
Expected: env tests PASS (5)

- [ ] **Step 7: เขียน test ของ router ก่อน**

`apps/web/src/app/router.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './router';

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

describe('routes', () => {
  it('renders the home page at /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'CertChain' })).toBeInTheDocument();
  });

  it('renders the Thai not-found page for unknown paths', async () => {
    renderAt('/does-not-exist');
    expect(await screen.findByText('ไม่พบหน้าที่ต้องการ')).toBeInTheDocument();
  });
});
```

- [ ] **Step 8: รันให้ fail**

Run: `pnpm -C apps/web test`
Expected: FAIL — `Failed to resolve import "./router"`

- [ ] **Step 9: เขียน router + หน้า + main**

`apps/web/src/features/public/HomePage.tsx`:

```tsx
export function HomePage() {
  return (
    <main className="mx-auto max-w-[1240px] px-6 py-16">
      <h1 className="font-display text-4xl text-ink">CertChain</h1>
      <p className="mt-4 text-ink-soft">แฟ้มสะสมผลงานและใบรับรองที่ตรวจสอบได้บนบล็อกเชน</p>
    </main>
  );
}
```

`apps/web/src/features/public/NotFoundPage.tsx`:

```tsx
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-[1240px] px-6 py-16">
      <h1 className="font-display text-3xl text-ink">ไม่พบหน้าที่ต้องการ</h1>
      <Link to="/" className="mt-4 inline-block text-focus underline">กลับหน้าแรก</Link>
    </main>
  );
}
```

`apps/web/src/app/router.tsx`:

```tsx
import { createBrowserRouter, type RouteObject } from 'react-router';
import { HomePage } from '../features/public/HomePage';
import { NotFoundPage } from '../features/public/NotFoundPage';

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
```

`apps/web/src/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import '@fontsource/ibm-plex-sans-thai/400.css';
import '@fontsource/ibm-plex-sans-thai/500.css';
import '@fontsource/ibm-plex-sans-thai/600.css';
import '@fontsource/anuphan/600.css';
import '@fontsource/anuphan/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import './index.css';
import { router } from './app/router';

const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
```

- [ ] **Step 10: tokens + Tailwind theme (จาก `docs/plan/DESIGN_SYSTEM.md` §2–3)**

`apps/web/src/styles/tokens.css`:

```css
:root {
  --paper: #eff2f5;
  --surface: #ffffff;
  --surface-sunk: #e4e9ee;
  --ink: #16283f;
  --ink-soft: #4a5c72;
  --muted: #8496a9;
  --rule: #cbd5df;
  --seal: #0e7c66;  /* ตรวจสอบแล้ว — ใช้กับสถานะเอกสารเท่านั้น */
  --void: #8c1d2e;  /* ถูกเพิกถอน */
  --amber: #a66a15; /* หมดอายุ/เตือน */
  --focus: #1f6feb;
  --r-sm: 4px;
  --r-md: 8px;
  --r-lg: 12px;
  --shadow-card: 0 1px 2px rgba(22, 40, 63, 0.06), 0 4px 12px rgba(22, 40, 63, 0.04);
}
```

`apps/web/src/index.css` (แทนทั้งไฟล์):

```css
@import 'tailwindcss';
@import './styles/tokens.css';

@theme inline {
  --color-paper: var(--paper);
  --color-surface: var(--surface);
  --color-surface-sunk: var(--surface-sunk);
  --color-ink: var(--ink);
  --color-ink-soft: var(--ink-soft);
  --color-muted: var(--muted);
  --color-rule: var(--rule);
  --color-seal: var(--seal);
  --color-void: var(--void);
  --color-amber: var(--amber);
  --color-focus: var(--focus);
  --radius-sm: var(--r-sm);
  --radius-md: var(--r-md);
  --radius-lg: var(--r-lg);
  --shadow-card: var(--shadow-card);
  --font-sans: 'IBM Plex Sans Thai', system-ui, sans-serif;
  --font-display: 'Anuphan', 'IBM Plex Sans Thai', sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, monospace;
}

/* Thai typography rules — DESIGN_SYSTEM §3 */
html {
  font-size: 16px;
  line-height: 1.65;
  word-break: normal;
  overflow-wrap: break-word;
  line-break: normal;
}
body {
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-sans);
}
h1, h2, h3 { line-height: 1.35; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
```

- [ ] **Step 11: รัน test + lint + typecheck + build**

```bash
pnpm -C apps/web test
pnpm -C apps/web lint
pnpm -C apps/web typecheck
pnpm -C apps/web build
```

Expected: test PASS (7), lint/typecheck ไม่มี error, build สร้าง `apps/web/dist`

- [ ] **Step 12: ลองเปิดจริง**

สร้าง `apps/web/.env.local` (ignored) ด้วยค่าชั่วคราว:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=sb_publishable_placeholder
```

Run: `pnpm -C apps/web dev` → เปิด http://localhost:5173
Expected: พื้นหลังเทาอมฟ้า (`--paper`), หัวเรื่อง "CertChain" ฟอนต์ Anuphan, ไม่มี error ใน console; `/xyz` แสดง "ไม่พบหน้าที่ต้องการ"

- [ ] **Step 13: Commit**

```bash
git add apps/web pnpm-lock.yaml
git status --short | grep -i '\.env' ; echo "exit=$? (ต้องเป็น 1)"
git commit -m "feat(web): scaffold React+TS app with router, query, Tailwind tokens and env guard

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `contracts/` — Hardhat 2 + สร้าง wallet

**Files:**
- Create: `contracts/package.json`, `contracts/hardhat.config.ts`, `contracts/tsconfig.json`, `contracts/scripts/gen-wallets.ts`, `contracts/contracts/.gitkeep`

**Interfaces:**
- Consumes: env `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `ETHERSCAN_API_KEY` จาก `../.env` (Task 1)
- Produces: `pnpm -C contracts compile|test|coverage`, network `sepolia` (มีเมื่อ env ครบ) — M1-1 เขียน `CertificateRegistry.sol` ต่อ

- [ ] **Step 1: ติดตั้ง**

```bash
mkdir -p contracts/contracts contracts/scripts && touch contracts/contracts/.gitkeep
```

`contracts/package.json`:

```json
{
  "name": "@certchain/contracts",
  "private": true,
  "scripts": {
    "compile": "hardhat compile",
    "test": "hardhat test",
    "coverage": "hardhat coverage",
    "typecheck": "tsc --noEmit"
  }
}
```

```bash
pnpm -C contracts add -D hardhat@^2.22 @nomicfoundation/hardhat-toolbox@^5 ethers@^6 dotenv typescript ts-node @types/node
pnpm -C contracts add @openzeppelin/contracts@^5
```

(ถ้า pnpm แจ้ง "Ignored build scripts" ให้รัน `pnpm approve-builds` แล้วเลือกแพ็กเกจของ hardhat/solc)

- [ ] **Step 2: config**

`contracts/hardhat.config.ts`:

```ts
import type { HardhatUserConfig } from 'hardhat/config';
import '@nomicfoundation/hardhat-toolbox';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../.env' });
const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ETHERSCAN_API_KEY } = process.env;

const config: HardhatUserConfig = {
  solidity: { version: '0.8.24', settings: { optimizer: { enabled: true, runs: 200 } } },
  // Sepolia is only defined when secrets exist, so compile/test work on CI without them.
  networks:
    SEPOLIA_RPC_URL && DEPLOYER_PRIVATE_KEY
      ? { sepolia: { url: SEPOLIA_RPC_URL, accounts: [DEPLOYER_PRIVATE_KEY] } }
      : {},
  etherscan: { apiKey: ETHERSCAN_API_KEY ?? '' },
  gasReporter: { enabled: process.env.REPORT_GAS === 'true', currency: 'USD' },
};

export default config;
```

`contracts/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["hardhat.config.ts", "scripts", "test"]
}
```

- [ ] **Step 3: script สร้าง wallet**

`contracts/scripts/gen-wallets.ts`:

```ts
import { Wallet } from 'ethers';

// Prints two fresh keypairs ONCE. Copy them into the root .env (never commit),
// store a backup in a password manager, then clear the terminal.
for (const label of ['DEPLOYER', 'SYSTEM_WALLET']) {
  const w = Wallet.createRandom();
  console.log(`# ${label} address: ${w.address}`);
  console.log(`${label}_PRIVATE_KEY=${w.privateKey}`);
}
```

- [ ] **Step 4: ตรวจว่า compile/test/typecheck ผ่าน**

```bash
pnpm -C contracts compile
pnpm -C contracts test
pnpm -C contracts typecheck
```

Expected: compile `Nothing to compile`, test `0 passing`, typecheck ไม่มี error (Node 26 อาจขึ้นเตือน "unsupported Node.js version" — ไม่กระทบ ให้ใช้ต่อได้)

- [ ] **Step 5: Commit**

```bash
git add contracts pnpm-lock.yaml
git commit -m "chore(contracts): scaffold Hardhat project and wallet generator

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Supabase local + migration profiles (สมัคร → profile, ข้อมูลส่วนตัวแยก, กันแก้ role)

**Files:**
- Create: `supabase/config.toml` (จาก `supabase init`), `supabase/migrations/20261013000001_profiles.sql`
- Test: `supabase/tests/database/01_profiles.test.sql`

**Interfaces:**
- Produces: ตาราง `public.profiles`, `public.profile_private`; enum `user_role`, `education_level`, `profile_visibility`; ฟังก์ชัน `public.is_platform_staff() → boolean`; trigger `on_auth_user_created`; สิทธิ์ update ของ authenticated บน profiles = `first_name, last_name, avatar_url, bio, skills, university, education_level, position, visibility`; บน profile_private = `address`

- [ ] **Step 1: init + start (ต้องเปิด Docker Desktop ก่อน)**

```bash
npx supabase init
npx supabase start
```

Expected: แสดง `API URL: http://127.0.0.1:54321` และ keys (publishable/anon, secret/service_role) — เก็บไว้ใช้ Task 7

- [ ] **Step 2: เขียน test ก่อน**

`supabase/tests/database/01_profiles.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"role":"learner","first_name":"A"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{"role":"super_admin"}');

select is((select role::text from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'learner', 'signup creates a learner profile');
select is((select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'learner', 'signup cannot self-assign super_admin');
select is((select email from public.profile_private where id = '11111111-1111-1111-1111-111111111111'),
  'a@test.local', 'email is stored in profile_private');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select throws_ok(
  $$ update public.profiles set role = 'super_admin' where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'user cannot change own role');

update public.profiles set bio = 'hi' where id = '11111111-1111-1111-1111-111111111111';
select is((select bio from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'hi', 'user can update own bio');

select is((select count(*)::int from public.profile_private), 1, 'user sees only own private row');

update public.profiles set bio = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
reset role;
select is((select bio from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'user cannot update another profile');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.profiles), 0, 'anon cannot list link_only profiles');
select throws_ok($$ select email from public.profile_private $$, '42501', null, 'anon cannot read profile_private');

select * from finish();
rollback;
```

- [ ] **Step 3: รันให้ fail**

Run: `npx supabase test db`
Expected: FAIL — `relation "public.profiles" does not exist`

- [ ] **Step 4: เขียน migration**

`supabase/migrations/20261013000001_profiles.sql`:

```sql
-- Profiles: public-safe fields only. Private contact data lives in profile_private.
create type public.user_role as enum ('learner','educator','institution_admin','platform_admin','super_admin');
create type public.education_level as enum ('secondary','higher','other');
create type public.profile_visibility as enum ('public','link_only','private');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'learner',
  first_name text,
  last_name text,
  avatar_url text,
  bio text,
  skills text[] not null default '{}',
  university text,
  education_level public.education_level,
  position text,
  visibility public.profile_visibility not null default 'link_only',
  share_slug text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profile_private (
  id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  address text
);

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;

create function public.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role in ('platform_admin','super_admin') from public.profiles where id = auth.uid()),
    false)
$$;

-- profiles
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: read public" on public.profiles
  for select to anon, authenticated using (visibility = 'public' and is_active);
create policy "profiles: staff read" on public.profiles
  for select to authenticated using (public.is_platform_staff());
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Column grants are the role-change guard: `role`, `is_active`, `share_slug` are not updatable by clients.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (first_name, last_name, avatar_url, bio, skills, university, education_level, position, visibility)
  on public.profiles to authenticated;

-- profile_private
create policy "private: read own" on public.profile_private
  for select to authenticated using (id = (select auth.uid()));
create policy "private: update own" on public.profile_private
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.profile_private from anon, authenticated;
grant select on public.profile_private to authenticated;
grant update (address) on public.profile_private to authenticated;

-- Signup trigger. Only self-service roles are accepted from user metadata;
-- anything else (e.g. "super_admin") silently becomes learner.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_user_meta_data->>'role';
begin
  insert into public.profiles (id, role, first_name, last_name, university)
  values (
    new.id,
    case when requested in ('learner','educator','institution_admin')
         then requested::public.user_role else 'learner' end,
    left(new.raw_user_meta_data->>'first_name', 100),
    left(new.raw_user_meta_data->>'last_name', 100),
    left(new.raw_user_meta_data->>'university', 200)
  );
  insert into public.profile_private (id, email) values (new.id, new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

- [ ] **Step 5: apply + รันให้ผ่าน**

```bash
npx supabase db reset
npx supabase test db
```

Expected: `01_profiles.test.sql .. ok`, `All tests successful.`

- [ ] **Step 6: Commit**

```bash
git add supabase
git commit -m "feat(db): add profiles with private data split, signup role whitelist and column grants

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Migration สถาบัน / ใบรับรอง / ตารางระบบ + RLS

**Files:**
- Create: `supabase/migrations/20261013000002_institutions_certificates.sql`
- Test: `supabase/tests/database/02_core_rls.test.sql`

**Interfaces:**
- Consumes: `public.profiles`, `public.is_platform_staff()` (Task 5)
- Produces: ตาราง `institutions, institution_members, wallets, certificates, portfolio_items, verification_requests, login_events, audit_logs, chain_txs, system_wallet_state, rate_limits`; ฟังก์ชัน `my_member_role(uuid) → member_role`, `is_inst_admin(uuid) → boolean`, `can_issue(uuid) → boolean` (client เรียกได้), `reserve_nonce() → bigint`, `check_rate_limit(text, int, interval) → boolean` (service_role เท่านั้น)

- [ ] **Step 1: เขียน test ก่อน**

`supabase/tests/database/02_core_rls.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- A, B = learners; C = owner of institution X (approved); Y = pending institution
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"learner"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"learner"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@test.local', '{"role":"institution_admin"}');

insert into public.institutions (id, owner_id, name, address, status) values
  ('99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'X', 'Tak', 'approved'),
  ('99999999-0000-0000-0000-00000000000b', 'cccccccc-0000-0000-0000-000000000003', 'Y', 'Tak', 'pending');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'owner', 'active');
insert into public.certificates (cert_uid, institution_id, issued_by, student_id, activity_name, doc_hash, status) values
  ('0x01', '99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'A1', repeat('1', 64), 'verified'),
  ('0x02', '99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'B1', repeat('2', 64), 'verified');

select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'every public table has RLS enabled');
select throws_ok(
  $$ insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash)
     values ('0x03', '99999999-0000-0000-0000-00000000000a', 'dup', repeat('1', 64)) $$,
  '23505', null, 'duplicate doc_hash is rejected');

-- as learner A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.certificates), 1, 'learner sees only own certificate');
select throws_ok(
  $$ insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash)
     values ('0x04', '99999999-0000-0000-0000-00000000000a', 'fake', repeat('4', 64)) $$,
  '42501', null, 'learner cannot insert a certificate');
select throws_ok($$ select * from public.wallets $$, '42501', null, 'learner cannot read wallets');
select throws_ok($$ select public.reserve_nonce() $$, '42501', null, 'learner cannot reserve a nonce');
select throws_ok($$ select public.check_rate_limit('x', 1, '1 minute') $$, '42501', null, 'learner cannot touch rate limits');
select lives_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path)
     values ('aaaaaaaa-0000-0000-0000-000000000001', 'mine', 'aaaaaaaa-0000-0000-0000-000000000001/x.pdf') $$,
  'learner can add own portfolio item');
select throws_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path)
     values ('bbbbbbbb-0000-0000-0000-000000000002', 'theirs', 'bbbbbbbb-0000-0000-0000-000000000002/x.pdf') $$,
  '42501', null, 'learner cannot add portfolio item for someone else');
select is(public.can_issue('99999999-0000-0000-0000-00000000000a'), false, 'learner cannot issue for X');

-- as institution owner C
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.certificates), 2, 'inst admin sees all certificates of own institution');
select is(public.can_issue('99999999-0000-0000-0000-00000000000a'), true, 'owner can issue for X');
select lives_ok($$ update public.institutions set website = 'https://x.ac.th' where id = '99999999-0000-0000-0000-00000000000a' $$,
  'inst admin can update public info');
select throws_ok($$ update public.institutions set status = 'approved' where id = '99999999-0000-0000-0000-00000000000b' $$,
  '42501', null, 'inst admin cannot self-approve');

-- as anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.institutions), 1, 'anon sees only approved institutions');
select throws_ok($$ select * from public.certificates $$, '42501', null, 'anon cannot read certificates table directly');

select * from finish();
rollback;
```

- [ ] **Step 2: รันให้ fail**

Run: `npx supabase test db`
Expected: `02_core_rls` FAIL — `relation "public.institutions" does not exist`; `01_profiles` ยัง ok

- [ ] **Step 3: เขียน migration**

`supabase/migrations/20261013000002_institutions_certificates.sql`:

```sql
create type public.member_role as enum ('owner','admin','issuer','member');
create type public.member_status as enum ('pending','active','removed');
create type public.inst_status as enum ('pending','approved','suspended');
create type public.cert_status as enum ('pending','verified','revoked','failed');
create type public.tx_status as enum ('pending','confirmed','failed');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  name text not null,
  contact_email text,
  address text not null,
  website text,
  logo_url text,
  status public.inst_status not null default 'pending',
  wallet_address text unique,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role public.member_role not null default 'member',
  status public.member_status not null default 'pending',
  department text,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, user_id)
);
create index on public.institution_members (user_id);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  address text not null unique,
  encrypted_private_key text not null,  -- AES-256-GCM, key = WALLET_ENC_KEY (Edge secrets only)
  created_at timestamptz not null default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  cert_uid text not null unique,
  institution_id uuid not null references public.institutions(id),
  issued_by uuid references public.profiles(id),
  student_id uuid references public.profiles(id),
  student_email text,
  activity_name text not null,
  description text,
  doc_hash text not null unique,        -- sha256 hex; unique = no duplicate issue
  ipfs_cid text,
  file_path text,
  status public.cert_status not null default 'pending',
  tx_hash_issue text,
  tx_hash_revoke text,
  revoke_reason text,
  expires_at timestamptz,
  contract_address text,
  idempotency_key uuid unique,
  issued_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.certificates (student_id);
create index on public.certificates (institution_id);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  title text,
  file_path text not null,              -- path in private bucket "portfolio"
  mime_type text,
  doc_hash text,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  status public.inst_status not null default 'pending',
  note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.login_events (
  id bigserial primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  email text,
  ip inet,
  user_agent text,
  success boolean not null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  meta jsonb,
  created_at timestamptz not null default now()
);

create table public.chain_txs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                   -- issue / revoke / approve_issuer
  ref_id uuid,
  tx_hash text unique,
  nonce bigint,
  status public.tx_status not null default 'pending',
  gas_used bigint,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create table public.system_wallet_state (
  id int primary key default 1 check (id = 1),
  address text not null,
  next_nonce bigint not null default 0
);

create table public.rate_limits (
  key text primary key,
  count int not null default 0,
  window_start timestamptz not null default now()
);

-- ===== RLS on =====
alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;
alter table public.wallets enable row level security;
alter table public.certificates enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.verification_requests enable row level security;
alter table public.login_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.chain_txs enable row level security;
alter table public.system_wallet_state enable row level security;
alter table public.rate_limits enable row level security;

-- Clients start with no table privileges; each grant below is deliberate.
revoke all on public.institutions, public.institution_members, public.wallets, public.certificates,
  public.portfolio_items, public.verification_requests, public.login_events, public.audit_logs,
  public.chain_txs, public.system_wallet_state, public.rate_limits
  from anon, authenticated;

-- ===== membership helpers (read-only, safe for clients) =====
create function public.my_member_role(inst uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select member_role from public.institution_members
  where institution_id = inst and user_id = auth.uid() and status = 'active'
$$;

create function public.is_inst_admin(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin'), false)
$$;

create function public.can_issue(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin','issuer'), false)
$$;

-- ===== institutions =====
create policy "inst: public read approved" on public.institutions
  for select to anon, authenticated using (status = 'approved');
create policy "inst: member read" on public.institutions
  for select to authenticated using (public.my_member_role(id) is not null or owner_id = (select auth.uid()));
create policy "inst: staff read" on public.institutions
  for select to authenticated using (public.is_platform_staff());
create policy "inst: admin update info" on public.institutions
  for update to authenticated using (public.is_inst_admin(id)) with check (public.is_inst_admin(id));
grant select on public.institutions to anon, authenticated;
-- status / approved_* / wallet_address / owner_id: Edge Function (service role) only
grant update (name, contact_email, address, website, logo_url) on public.institutions to authenticated;

-- ===== institution_members (writes via Edge Function) =====
create policy "members: self read" on public.institution_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy "members: inst admin read" on public.institution_members
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "members: staff read" on public.institution_members
  for select to authenticated using (public.is_platform_staff());
grant select on public.institution_members to authenticated;

-- ===== certificates (writes via Edge Function; public verify via Edge Function) =====
create policy "certs: recipient read" on public.certificates
  for select to authenticated using (student_id = (select auth.uid()));
create policy "certs: issuer read" on public.certificates
  for select to authenticated using (issued_by = (select auth.uid()));
create policy "certs: inst admin read" on public.certificates
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "certs: staff read" on public.certificates
  for select to authenticated using (public.is_platform_staff());
grant select on public.certificates to authenticated;

-- ===== portfolio_items (owner CRUD) =====
create policy "portfolio: owner all" on public.portfolio_items
  for all to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
grant select, insert, delete on public.portfolio_items to authenticated;
grant update (title, is_public) on public.portfolio_items to authenticated;

-- ===== verification_requests =====
create policy "vreq: inst admin read" on public.verification_requests
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "vreq: staff read" on public.verification_requests
  for select to authenticated using (public.is_platform_staff());
grant select on public.verification_requests to authenticated;

-- ===== staff-only logs =====
create policy "login_events: staff read" on public.login_events
  for select to authenticated using (public.is_platform_staff());
create policy "audit: staff read" on public.audit_logs
  for select to authenticated using (public.is_platform_staff());
create policy "chain_txs: staff read" on public.chain_txs
  for select to authenticated using (public.is_platform_staff());
grant select on public.login_events, public.audit_logs, public.chain_txs to authenticated;

-- wallets, system_wallet_state, rate_limits: no policies, no grants = service role only.

-- ===== service-role functions (PROJECT_PLAN §15.4) =====
create function public.reserve_nonce() returns bigint
language sql security definer set search_path = '' as $$
  update public.system_wallet_state set next_nonce = next_nonce + 1 where id = 1
  returning next_nonce - 1;
$$;

create function public.check_rate_limit(p_key text, p_limit int, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  insert into public.rate_limits as r (key, count, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    count = case when r.window_start < now() - p_window then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end;
  select count <= p_limit into ok from public.rate_limits where key = p_key;
  return ok;
end $$;

-- Without this, anyone could call these through PostgREST RPC.
revoke execute on function public.reserve_nonce() from public, anon, authenticated;
revoke execute on function public.check_rate_limit(text, int, interval) from public, anon, authenticated;
grant execute on function public.reserve_nonce() to service_role;
grant execute on function public.check_rate_limit(text, int, interval) to service_role;
```

- [ ] **Step 4: apply + รันให้ผ่าน**

```bash
npx supabase db reset
npx supabase test db
```

Expected: `01_profiles .. ok`, `02_core_rls .. ok`, `All tests successful.`
(ถ้า test "inst admin cannot self-approve" ได้ผลเป็น "0 rows updated" แทน 42501 แปลว่ามี grant update ทั้งตารางหลงอยู่ — ตรวจว่า `revoke all` รันก่อน `grant update (...)`)

- [ ] **Step 5: Commit**

```bash
git add supabase
git commit -m "feat(db): add institutions, certificates and system tables with locked-down RLS

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Storage buckets + seed super_admin

**Files:**
- Create: `supabase/migrations/20261013000003_storage.sql`, `scripts/seed-super-admin.ts`
- Modify: `package.json` (root — เพิ่ม script + dep)
- Test: `supabase/tests/database/03_storage.test.sql`

**Interfaces:**
- Consumes: `public.profiles` (Task 5)
- Produces: buckets `certificates` (public, PDF ≤10MB, เขียนได้เฉพาะ service), `portfolio` (private, PDF/PNG/JPG ≤10MB, เจ้าของเขียน/อ่านเฉพาะโฟลเดอร์ `<uid>/`), `avatars` (public, PNG/JPG ≤2MB, เจ้าของเขียนโฟลเดอร์ `<uid>/`); `pnpm seed:super-admin <email>`

- [ ] **Step 1: เขียน test ก่อน**

`supabase/tests/database/03_storage.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{}');

select is((select public from storage.buckets where id = 'portfolio'), false, 'portfolio bucket is private');
select is((select file_size_limit from storage.buckets where id = 'portfolio'), 10485760::bigint, 'portfolio limit 10 MB');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('portfolio', 'aaaaaaaa-0000-0000-0000-000000000001/a.pdf') $$,
  'owner can upload into own portfolio folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('portfolio', 'bbbbbbbb-0000-0000-0000-000000000002/a.pdf') $$,
  '42501', null, 'cannot upload into another user folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('certificates', 'fake.pdf') $$,
  '42501', null, 'client cannot upload certificates');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/me.png') $$,
  'owner can upload own avatar');

select * from finish();
rollback;
```

- [ ] **Step 2: รันให้ fail**

Run: `npx supabase test db`
Expected: `03_storage` FAIL — `got: NULL, expected: false` (bucket ยังไม่มี)

- [ ] **Step 3: เขียน migration**

`supabase/migrations/20261013000003_storage.sql`:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('certificates', 'certificates', true,  10485760, array['application/pdf']),
  ('portfolio',    'portfolio',    false, 10485760, array['application/pdf','image/png','image/jpeg']),
  ('avatars',      'avatars',      true,  2097152,  array['image/png','image/jpeg']);

-- portfolio: private; owner reads/writes only "<uid>/..." (public views get signed URLs from an Edge Function in M3)
create policy "portfolio: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portfolio: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portfolio: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- avatars: public read via public URL; owner writes own folder
create policy "avatars: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- certificates: no client policies — written by issue-certificate with the service role.
```

หมายเหตุ: magic bytes ตรวจใน Edge Function (M3-4) — `allowed_mime_types` ของ bucket เชื่อ header จาก client จึงเป็นแค่ชั้นแรก

- [ ] **Step 4: apply + รันให้ผ่าน**

```bash
npx supabase db reset
npx supabase test db
```

Expected: 3 ไฟล์ ok, `All tests successful.`

- [ ] **Step 5: เขียน seed script**

```bash
pnpm add -w -D @supabase/supabase-js
```

ใน root `package.json` ส่วน `"scripts"` เพิ่ม:

```json
"seed:super-admin": "node --env-file=.env scripts/seed-super-admin.ts"
```

`scripts/seed-super-admin.ts`:

```ts
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

// The only way to create a super_admin (PROJECT_PLAN §10.2). Needs the service-role key,
// so it runs on a developer machine only — never in the web app or CI.
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2];

if (!url || !key || !email) {
  console.error('usage: pnpm seed:super-admin <email>   (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env)');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
const password = randomBytes(18).toString('base64url');

const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error || !data.user) {
  console.error(`create user failed: ${error?.message}`);
  process.exit(1);
}

const { error: roleError } = await admin.from('profiles').update({ role: 'super_admin' }).eq('id', data.user.id);
if (roleError) {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error(`set role failed, user removed: ${roleError.message}`);
  process.exit(1);
}

console.log(`super_admin created: ${email}`);
console.log(`password (shown once — store it in a password manager now): ${password}`);
```

- [ ] **Step 6: ทดสอบ seed กับ local**

สร้าง `.env` ที่ root (ignored) จากค่า `npx supabase status`:

```dotenv
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SERVICE_ROLE_KEY=<secret / service_role key จาก supabase status>
```

```bash
pnpm seed:super-admin admin@test.local
npx supabase db query "select p.role from public.profiles p join public.profile_private pp using (id) where pp.email = 'admin@test.local'"
```

(ถ้า CLI เวอร์ชันนี้ไม่มี `db query` ให้เปิด Studio ที่ http://127.0.0.1:54323 → SQL editor แล้วรันคำสั่ง select เดียวกัน)

Expected: script พิมพ์ `super_admin created: admin@test.local` + password; query ได้ `super_admin`
รันซ้ำด้วยอีเมลเดิม → Expected: `create user failed: ...already been registered` และ exit 1

- [ ] **Step 7: Commit**

```bash
git status --short | grep -E '(^| )\.env$' ; echo "exit=$? (ต้องเป็น 1)"
git add supabase scripts package.json pnpm-lock.yaml
git commit -m "feat(db): add storage buckets with owner-folder policies and super_admin seed script

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: CI + pre-commit gitleaks + PR template

**Files:**
- Create: `.github/workflows/ci.yml`, `.githooks/pre-commit`, `.github/pull_request_template.md`

**Interfaces:**
- Consumes: root scripts `lint/typecheck/test` (Task 2), web build (Task 3), contracts scripts (Task 4), `supabase/tests` (Task 5–7)
- Produces: CI jobs ชื่อ `secrets`, `node`, `db` — ใช้ตั้ง required checks ใน branch protection (Task 9)

- [ ] **Step 1: pre-commit hook**

`.githooks/pre-commit`:

```sh
#!/bin/sh
# Blocks commits that contain secrets. Install gitleaks: winget install gitleaks
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks git --staged --redact --no-banner || {
    echo "gitleaks: possible secret in staged changes — commit blocked" >&2
    exit 1
  }
else
  echo "warning: gitleaks not installed (winget install gitleaks) — secret scan skipped" >&2
fi
```

```bash
chmod +x .githooks/pre-commit
git update-index --chmod=+x .githooks/pre-commit 2>/dev/null || true
git config core.hooksPath .githooks
winget install --id Gitleaks.Gitleaks -e
```

- [ ] **Step 2: ทดสอบว่า hook บล็อกได้จริง**

```bash
echo "SYSTEM_WALLET_PRIVATE_KEY=0x$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")" > leak-test.txt
git add leak-test.txt
git commit -m "test: should be blocked"
```

Expected: `gitleaks: possible secret in staged changes — commit blocked` และ commit ไม่เกิด
(ถ้า gitleaks ไม่จับ private key รูปแบบนี้ ให้ลองไฟล์ที่มี `-----BEGIN RSA PRIVATE KEY-----` แทน — เป้าหมายคือยืนยันว่า hook ทำงาน)

```bash
git reset -q leak-test.txt && rm leak-test.txt
```

- [ ] **Step 3: CI workflow**

`.github/workflows/ci.yml`:

```yaml
name: ci
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  secrets:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}

  node:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm audit --audit-level high
      - name: no secret Supabase keys referenced in the web app
        run: |
          if grep -rniE 'service_role|sb_secret_' apps/web/src --include='*.ts' --include='*.tsx' --exclude='env.ts' --exclude='env.test.ts'; then
            echo "secret key reference found in apps/web" && exit 1
          fi
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm -C apps/web build
      - run: pnpm -C contracts compile

  db:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with: { version: latest }
      - run: supabase db start
      - run: supabase test db
```

- [ ] **Step 4: PR template (checklist จาก spec §5)**

`.github/pull_request_template.md`:

```markdown
## สรุป
<!-- ทำอะไร / งานไหนใน docs/plan/PROGRESS.md (เช่น M2-3) -->

## วิธีทดสอบ
<!-- คำสั่งหรือขั้นตอน -->

## Security checklist (ไม่ผ่าน = ไม่ merge)
- [ ] ไม่มี `.env` / private key / secret ใน diff
- [ ] Edge Function: ตรวจ JWT + role, zod (`packages/shared`), try/catch, ตอบ `{ error: code }` เท่านั้น, CORS เฉพาะ `APP_URL`
- [ ] ตาราง/คอลัมน์ใหม่: เปิด RLS, grant เฉพาะที่จำเป็น, มี pgTAP test ว่าผู้ใช้ A แตะข้อมูลผู้ใช้ B ไม่ได้
- [ ] Frontend: ไม่มี `dangerouslySetInnerHTML`, ไม่เก็บ token เอง, component ไม่เรียก supabase ตรง (ผ่าน `services/`)
- [ ] ข้อความ UI ตาม `docs/plan/GLOSSARY.md`, error แสดงผ่าน `msgOf()`
- [ ] อัปเดต `docs/plan/PROGRESS.md` แล้ว
```

- [ ] **Step 5: รันชุดเดียวกับ CI ในเครื่อง**

```bash
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm lint && pnpm typecheck && pnpm test
pnpm -C apps/web build
pnpm -C contracts compile
npx supabase test db
```

Expected: ทุกคำสั่ง exit 0 (ถ้า `pnpm audit` เจอ high ให้ `pnpm update <pkg>` หรือเพิ่ม `pnpm.overrides` ใน root package.json แล้วรันใหม่)

- [ ] **Step 6: Commit**

```bash
git add .github .githooks
git commit -m "ci: add secret scan, audit, lint/typecheck/test, build and pgTAP jobs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: บัญชีภายนอก + Supabase cloud + push + checkpoint M0 (👤 ผู้ใช้ทำ, Claude ช่วยตรวจ)

ขั้นนี้ต้องใช้บัญชีจริงของผู้ใช้ — Claude ห้ามกรอกรหัสผ่าน/คีย์แทน ให้ผู้ใช้ทำเองแล้วแจ้งผล

**Files:**
- Modify: `.env` (local, ignored), `docs/plan/PROGRESS.md` (ส่วน "ของจริงที่มีอยู่แล้ว" — ใส่เฉพาะค่าที่ไม่ใช่ secret: project ref, address)

- [ ] **Step 1: 👤 สมัคร/สร้างคีย์ (ตาม `docs/plan/WORKFLOW.md` §0.2)**

| # | ที่ไหน | ทำอะไร | ใส่ใน `.env` |
|---|---|---|---|
| 1 | supabase.com | New project `certchain-dev` (Singapore) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| 2 | alchemy.com | Create app → Ethereum Sepolia | `SEPOLIA_RPC_URL` |
| 3 | pinata.cloud | API Key (pinFileToIPFS, unpin) | `PINATA_JWT` |
| 4 | resend.com | API Key | `RESEND_API_KEY` |
| 5 | dash.cloudflare.com | Turnstile → Add site (localhost) | `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` |
| 6 | etherscan.io | API Key | `ETHERSCAN_API_KEY` |

- [ ] **Step 2: 👤 สร้าง wallet + key เข้ารหัส**

```bash
pnpm -C contracts exec hardhat run scripts/gen-wallets.ts
node -e "console.log('WALLET_ENC_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```

คัดลอก `DEPLOYER_PRIVATE_KEY`, `SYSTEM_WALLET_PRIVATE_KEY`, `WALLET_ENC_KEY` ลง `.env` + เก็บสำรองใน password manager → ล้างหน้าจอ terminal
ขอ Sepolia ETH ให้ทั้ง 2 address (Alchemy faucet / Google Cloud faucet / pk910 PoW faucet) อย่างน้อย 0.1 ETH ต่อ address

- [ ] **Step 3: 👤 link + push schema ขึ้น cloud**

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push
pnpm seed:super-admin <อีเมลแอดมินจริง>
```

Expected: `db push` apply 3 migrations; seed พิมพ์ password ครั้งเดียว

- [ ] **Step 4: 👤 GitHub**

1. push branch: `git push -u origin HEAD` แล้วเปิด PR เข้า `main`
2. Settings → Branches → Add rule `main`: Require a pull request (1 approval), Require status checks: `secrets`, `node`, `db`
3. เชิญเพื่อนเป็น collaborator (Write)

- [ ] **Step 5: ✅ Checkpoint M0 — ตรวจทุกข้อ**

- [ ] CI บน PR เขียวทั้ง 3 job
- [ ] `pnpm -C apps/web dev` เปิดได้ (ชี้ cloud dev ใน `apps/web/.env.local`)
- [ ] `npx supabase test db` ผ่าน 3 ไฟล์
- [ ] `git log -p | grep -iE 'PRIVATE_KEY=0x|sb_secret_|service_role.*ey'` ไม่พบอะไร
- [ ] ทั้ง 2 wallet มี Sepolia ETH (เช็กบน sepolia.etherscan.io)
- [ ] `docs/plan/PROGRESS.md`: M0-1…M0-5 = ✅, กรอก project ref + address (ไม่ใช่ private key), Changelog เพิ่มบรรทัด
- [ ] `docs/plan/THESIS_MAP.md` Phase 0: ตาราง 9 ข้อ + เหตุผลอยู่ใน `DECISIONS.md` แล้ว

```bash
git add docs/plan/PROGRESS.md
git commit -m "docs: mark M0 complete

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

ผ่านแล้ว → แจ้งผู้ใช้ + เขียนแผน M1
