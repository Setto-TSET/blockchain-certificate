# CertChain — ลำดับการทำงานแบบละเอียด (Execution Runbook)

> **สถานะเอกสาร: แผนคร่าว ๆ ปรับตามหน้างานได้** — ลำดับ, เวลา, เกณฑ์ผ่าน เป็นแนวทางเริ่มต้น ไม่ใช่สัญญา; สลับ/ย่อ/ขยายได้เมื่อสถานการณ์จริงต่าง เพียงแจ้งผู้ใช้และบันทึกการเปลี่ยนแปลงท้าย `DECISIONS.md` (ดูหัวข้อ "กติกาเมื่อแผนไม่ตรงความจริง" ท้ายไฟล์)
> ใช้คู่กับ `PROJECT_PLAN.md` (spec + โค้ดอ้างอิงในหัวข้อ 15) — ไฟล์นี้บอก "ทำอะไร ตามลำดับไหน สั่งคำสั่งอะไร และเช็กยังไงว่าผ่าน"
> 👤 = ผู้ใช้ (ฟิว) ทำเอง, 🤖 = Claude Code ทำ, ✅ = เกณฑ์ผ่าน Phase
> กติกา: จบแต่ละ Phase → 🤖 สรุปงาน + วิธีทดสอบ + งานค้างของ 👤 → **รอยืนยันก่อนไปต่อ**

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
> ทุก commit ใช้ Conventional Commits; push ขึ้น GitHub อย่างน้อยจบ Phase ละครั้ง

---

## Dependency ภาพรวม

```
P0 ─► P1 ─► P2 ─► P3 ─► P4 ─► P5 ─► P6 ─► P7 ─► P8 ─► P9 ─► P10
      └──── P2 เริ่มขนานได้หลัง 1.1 ────┘     (P5/P6 สลับได้)
```

หลักคิด: จบ P3 ต้อง demo แก่นของงาน (ออกใบ→ตรวจสอบ→เพิกถอน) ผ่าน CLI ได้ก่อนมีหน้าเว็บ

---

## Phase 0 — ตัดสินใจ + เตรียมบัญชี + Scaffold (0.5–1 วัน)

### 0.1 ตัดสินใจ 🤖→👤
1. 🤖 ถามคำถามหัวข้อ 0 ของ PROJECT_PLAN.md ทั้ง 9 ข้อในข้อความเดียว พร้อมค่าแนะนำ
2. 👤 ตอบ / สั่ง "ใช้ค่าแนะนำทั้งหมด"
3. 🤖 สร้าง `DECISIONS.md` บันทึกคำตอบ + วันที่ + เหตุผลสั้น ๆ

### 0.2 เตรียมบัญชี 👤 (🤖 พิมพ์ checklist นี้ให้ก่อน แล้วรอ)
| # | ทำอะไร | เก็บอะไร |
|---|---|---|
| 1 | supabase.com → New project `certchain-dev` (region Singapore) | Project URL, anon key, service_role key, Project ref, DB password |
| 2 | pinata.cloud → API Keys → New Key (scope: pinFileToIPFS, unpin) | JWT |
| 3 | alchemy.com → Create app → Ethereum Sepolia | HTTPS RPC URL |
| 4 | resend.com → API Key (dev ใช้ onboarding domain ได้) | API key |
| 5 | dash.cloudflare.com → Turnstile → Add site (managed, localhost + โดเมนจริง) | site key, secret key |
| 6 | etherscan.io → API key (ไว้ verify contract) | API key |
| 7 | GitHub → repo ว่าง `certchain` (private) | remote URL |

### 0.3 Scaffold 🤖
ตามคำสั่งใน PROJECT_PLAN.md **15.1** ทีละบล็อก:
1. โครง monorepo + pnpm workspace + git init
2. `apps/web` (Vite react-ts) + deps + Tailwind + shadcn init + ESLint/Prettier + `tsconfig` strict
3. `contracts` (Hardhat TS) + config ตาม **15.2**
4. `supabase init` + link project
5. สร้าง `.env.example` (หัวข้อ 9 ครบทุกตัว), `.env` จริงจากค่าของ 👤, `.gitignore` มี `.env*` ตั้งแต่ commit แรก
6. `scripts/gen-wallets.ts` 🤖 สร้าง wallet 2 อัน (deployer, system) → พิมพ์ address+PK ครั้งเดียว → 👤 เก็บใน password manager แล้วใส่ `.env`
7. 👤 เติม Sepolia ETH ทั้ง 2 address จาก faucet (Alchemy faucet / sepoliafaucet) อย่างน้อย 0.1 ETH/อัน
8. `CLAUDE.md`: "อ่าน PROJECT_PLAN.md (สวมบทบาทหัวข้อ 14) และทำตาม WORKFLOW.md; อย่าข้าม checkpoint"
9. commit: `chore: scaffold monorepo` → push

### 0.4 กัน Supabase free tier หลับ 🤖
- สร้าง `.github/workflows/keepalive.yml`: cron รายวัน ยิง `select 1` ผ่าน REST (`curl $SUPABASE_URL/rest/v1/ -H "apikey: $ANON_KEY"`) — กัน project pause หลังไม่มี activity 7 วัน

### ✅ ผ่านเมื่อ
- [ ] `pnpm -C apps/web dev` เปิด http://localhost:5173 ได้
- [ ] `pnpm -C contracts hardhat compile` ผ่าน
- [ ] `git log` ไม่มีไฟล์ secret; `DECISIONS.md` ครบ 9 ข้อ
- [ ] ทั้ง 2 wallet มี ETH (เช็ก etherscan)

---

## Phase 1 — Database + Auth + OTP (2–3 วัน)

### 1.1 Migrations 🤖
1. เขียน `supabase/migrations/0001_init.sql` = หัวข้อ 5 ส่วนแรกทั้งหมด (enums → ตาราง → helpers → RLS → trigger `handle_new_user` สร้าง profiles จาก `raw_user_meta_data` + trigger `prevent_role_change`)
2. เขียน `0002_extensions.sql` = หัวข้อ 5 ส่วน migration 0002 + SQL functions ใน **15.4** (`reserve_nonce`, `check_rate_limit`)
3. `supabase db push` → ตรวจใน Dashboard ว่าตารางครบ
4. สร้าง storage buckets ทั้ง 6 + policies (ทำเป็น migration ด้วย `insert into storage.buckets` + policy SQL)
5. `supabase gen types typescript --linked > apps/web/src/types/database.ts`
6. commit: `feat(db): initial schema, RLS, storage buckets`

### 1.2 ตั้งค่า Auth ใน Dashboard 👤 (🤖 เขียน `docs/setup-auth.md` เป็น checklist ให้)
- [ ] Authentication → Providers → Email: เปิด Confirm email
- [ ] Email Templates (Confirm signup / Magic Link / Reauthentication): ใส่ `{{ .Token }}` เด่น ๆ ใน template ภาษาไทย (🤖 เตรียม HTML ให้ก๊อป)
- [ ] Auth → Settings: OTP expiry 600, password ขั้นต่ำ 8
- [ ] SMTP: ใส่ Resend (host smtp.resend.com, user `resend`, pass = API key) + From address
- [ ] Database → Extensions: เปิด `pg_trgm`, `pg_cron`, `pg_net`

### 1.3 Seed 🤖
- `apps/api/scripts/seed.ts` (ใช้ service key): super_admin (อีเมล 👤 ระบุ), system_config defaults, (system_wallet_state ย้ายไป Phase 2)
- dev เพิ่ม: สถาบันตัวอย่าง 2 + learner 5 + educator 3
- รัน `pnpm -C apps/api seed` (dev: `--dev`) → 👤 ทดสอบ login super_admin

### 1.4 Frontend auth 🤖 (ลำดับไฟล์)
1. `lib/supabase.ts`, `lib/api.ts` (invoke wrapper), `features/auth/useAuth.tsx` ตาม **15.8**
3. `app/router.tsx`: โครง route ทั้ง 3 โซน + guards + `/403` + `/404`
4. หน้า `/register` เป็น **wizard 5 ขั้น (สเปค 8.2)** — บทบาท → ข้อมูล → บัญชี+PDPA → OTP → เสร็จสิ้น; autosave ร่างลง sessionStorage; ขั้น OTP คือ `/verify-email` เดิมฝังใน wizard
5. ขั้น OTP ใน wizard: ช่อง 6 หลัก auto-focus ต่อช่อง, resend cooldown 60s → `verifyOtp({type:'signup'})` → ขั้นเสร็จสิ้น → `/me/dashboard`
6. `/login` + 2-step OTP ตาม DECISIONS ข้อ 1 (สถานะอ่านจาก JWT `amr` — D-011), `/admin/login` บังคับ OTP เสมอ
7. Layout + sidebar ทั้ง 3 โซน (เมนูตาม role, ยังชี้หน้าเปล่า)
8. commit: `feat(auth): signup/login with email OTP, guards, layouts`

### 1.5 ทดสอบ RLS 🤖
- pgTAP: `supabase/tests/*.test.sql` (`pnpm db:test`, รันใน CI ทุก PR) — ครอบคลุมผู้เรียน/สมาชิก/เจ้าของสถาบัน/เจ้าหน้าที่/ผู้ไม่เข้าสู่ระบบ (D-012)

### ✅ ผ่านเมื่อ
- [ ] สมัครด้วยอีเมลจริง → ได้เมล OTP ภายใน 1 นาที → ยืนยัน → เข้า `/me` ได้
- [ ] `pnpm db:test` ผ่านทุกข้อ (local + CI)
- [ ] learner เปิด `/admin` → เด้ง `/403`; super_admin เข้าได้
- [ ] ปิด-เปิดแท็บใหม่ session ยังอยู่; logout แล้วกลับหน้า login

---

## Phase 2 — Smart Contract (2–3 วัน; เริ่มขนานได้หลัง 1.1)

### 2.1 พัฒนา 🤖
1. `contracts/contracts/CertificateRegistry.sol` ตามหัวข้อ 6 (+ `issueBatch(bytes32[] certUids, bytes32[] docHashes, string[] cids, address issuer, bytes32[] studentIdHashes)` ถ้า DECISIONS #4 = มี; require ทุก array ยาวเท่ากัน ≤ 50)
2. `test/CertificateRegistry.test.ts` — case ขั้นต่ำ:
   - approve/revoke issuer เฉพาะ owner; event ถูก emit
   - issue สำเร็จ / certUid ซ้ำ revert / docHash ซ้ำ revert / issuer ไม่ approved revert / ไม่ใช่ owner revert
   - revoke สำเร็จ / ซ้ำ revert / ใบไม่มี revert
   - verify: 0 not found, 1 verified, 2 revoked, 2 เมื่อ issuer ถูกถอน; verifyByHash ทุกทาง
   - issueBatch: สำเร็จ 50, array ไม่เท่ากัน revert, มีตัวซ้ำ revert ทั้งก้อน
3. `npx hardhat test` → `npx hardhat coverage` ≥ 90% → gas report บันทึก `docs/contract.md`

### 2.2 Deploy 🤖 + 👤
1. `scripts/deploy.ts`: deploy → โอน ownership ให้ system wallet → พิมพ์ค่า `.env` (CONTRACT_ADDRESS, VITE_CONTRACT_ADDRESS) + คำสั่ง SQL อัปเดต `system_config` ให้ 👤 คัดลอกเอง
2. `npx hardhat verify --network sepolia <ADDR>`
3. `scripts/approve-test-issuer.ts` (ไว้ใช้ทดสอบมือ)
4. 👤 เปิด Etherscan เช็ก verified + เซฟ screenshot ลงเล่ม
5. commit: `feat(contract): CertificateRegistry + tests + sepolia deploy`

### ✅ ผ่านเมื่อ
- [ ] test เขียวหมด, coverage ≥ 90%, `docs/contract.md` มีตาราง gas
- [ ] address บน Sepolia อ่านโค้ดได้บน Etherscan
- [ ] export ABI ไป `apps/api/src/lib/CertificateRegistry.abi.json` แล้ว

---

## Phase 3 — API Routes แก่นระบบ (3–4 วัน)

ลำดับบังคับ (พึ่งกันเป็นชั้น):

1. **`apps/api/src/lib/`** — handler (มีแล้วจาก Phase 0), supabaseAdmin, crypto, chain, pinata ตาม **15.3**, `scan/` ตาม **15.13** (+migration 0004), validate.ts, notify.ts (in-app ก่อน)
   → รัน `scripts/test-scan.ts` ผ่านก่อนไปต่อ (รวมเคส .exe ปลอมนามสกุล และ PDF ฝัง OpenAction)
2. **`apps/api/src/lib/wallets/`** provider abstraction ตาม **15.12** (interface + localAes เต็ม + localKms เต็ม + waas stub) + migration 0003 → รัน `scripts/test-wallet-provider.ts` ผ่านทั้ง local_aes
3. **`upload-file`** — ด่านสแกนกลาง (ทุก bucket ปิด client insert) → ทดสอบอัปไฟล์ดี/ไฟล์เสียผ่าน curl
4. **`create-wallet`** (ใช้ getProvider) → ทดสอบ: เรียก 2 ครั้ง address เดิม (idempotent)
5. **`register-institution`** → สร้าง inst + owner membership + verification_request + เปลี่ยน role
6. **`approve-institution`** → สร้าง wallet สถาบันถ้ายังไม่มี → `sendTx('approve_issuer', ...)` → status approved
7. **`render-certificate`** ตาม **15.5** + ฟอนต์ **15.11** → **ทดสอบ determinism**: `scripts/test-render.ts` render ซ้ำ 2 ครั้ง hash เท่ากัน (บังคับผ่านก่อนไปต่อ)
8. **`issue-certificate`** (upload mode สแกนก่อน hash — hash จาก bytes ที่เก็บจริง) — flow 11 ขั้นในหัวข้อ 7 (template/upload mode, idempotency, reserve_nonce, chain_txs, unclaimed)
9. **`verify-certificate`** — by id / cert_uid / file; `check_rate_limit('verify:'+ip, 30, '1 min')`; อ่านเชนเสมอ; map สถานะ+expired
10. **`revoke-certificate`** — สิทธิ์ตามหัวข้อ 7 + reauth check ตาม **15.6**
11. **`claim-certificates`** + Database Webhook (auth.users UPDATE email_confirmed_at) → เรียก function นี้

ระหว่างทาง: `pnpm -C apps/api dev` + `scripts/api-smoke.sh` (curl ทุก function: happy path + no-JWT 401 + role ผิด 403)

### ✅ ผ่านเมื่อ — รัน `scripts/demo-e2e.sh` จบใน run เดียว
- [ ] สมัครสถาบัน → อนุมัติ → Etherscan มี IssuerApproved
- [ ] ออกใบ template mode → PDF ใน Storage เปิดได้ + CID เปิดผ่าน gateway ได้ + tx confirmed
- [ ] verify by id = `verified`; ไฟล์ต้นฉบับ = `verified`; ไฟล์แก้ 1 byte (`printf '\x00' >> copy.pdf`) = `unverified`
- [ ] revoke → verify = `revoked`
- [ ] ออกใบให้อีเมลไม่มีบัญชี → สมัครอีเมลนั้น → confirm → ใบผูกอัตโนมัติ (claim)
- [ ] deploy จริง: Vercel project `certchain-api` + Environment Variables ครบตาม `.env.example`

---

## Phase 4 — API Routes เสริม + cron (2–3 วัน)

ลำดับ:
1. `create-invitation` / `accept-invitation` / `manage-member` (รวมกติกา owner)
2. `issue-batch` (`waitUntil` จาก `@vercel/functions`, chunk 10, อัปเดต job realtime) + CSV schema **15.9**
3. `/api/cron/reconcile-txs` → pg_cron ทุก 2 นาที (header `X-Cron-Secret`) (`select cron.schedule(... net.http_post(...))` — 🤖 เขียน migration 0003 สำหรับ cron jobs + service key ใน vault)
4. `check-wallet-balance` (cron รายชั่วโมง) / `cleanup` (cron 03:00)
5. `update-recipient`, `manage-platform-admin`, `admin-delete-user`, `delete-account`, `export-data`, `log-login`
6. notify.ts เพิ่ม email ผ่าน Resend + template ไทย (🤖 ทำ base template HTML เดียว ใช้ทุกเมล)

### ✅ ผ่านเมื่อ
- [ ] batch CSV 20 แถว → job done ครบ; ใส่แถว email ผิด format → failed เฉพาะแถวนั้น + retry ได้
- [ ] kill `pnpm -C apps/api dev` กลาง batch → รอ cron → job เดินต่อจนจบ
- [ ] ตัด ETH ให้เหลือน้อย (หรือ mock threshold สูง) → super_admin ได้เมลแจ้งเตือน
- [ ] invitation: educator ใช้ code → เป็น issuer; ใช้ซ้ำเกิน max_uses → ปฏิเสธ
- [ ] `export-data` ได้ zip ลิงก์หมดอายุ 24 ชม.; `delete-account` แล้ว login ไม่ได้
- [ ] อัปโหลด EICAR/PDF ฝังสคริปต์จาก UI → เด้ง fail พร้อมเหตุผล และไม่มีแถวใหม่ใน Storage/DB; แถวโผล่ใน upload_rejections ให้ admin เห็น

---

## Phase 5 — Frontend โซนบุคคล `/me` (3–4 วัน)

ลำดับหน้า (แต่ละหน้า: สร้าง component → ต่อ API → loading/empty/error → responsive):
1. `dashboard` — cards นับเอกสารตามสถานะ (query certificates + portfolio_items)
2. `profile` — ฟอร์ม + upload avatar (Storage) + skills tag + privacy modal + ปุ่มแชร์ (สร้าง/copy `share_slug`)
3. `upload` — dropzone หลายไฟล์ → ตรวจ MIME/ขนาด client (กรองเบื้องต้น) → ส่งผ่าน `upload-file` (สถานะ "กำลังตรวจสอบความปลอดภัย…") → fail แสดงเหตุผลไทย+คำแนะนำ, pass เข้า portfolio_items
4. `documents` — ตารางรวม 2 แหล่ง + filter category/สถานะ + pagination; detail drawer: hash, CID (ลิงก์ gateway), tx (ลิงก์ Etherscan), สถานะ; ปุ่ม **ดาวน์โหลดต้นฉบับ** (signed URL ไฟล์เดิม) แยกจาก **ส่งออก PNG/JPG** (html2canvas จากพรีวิว); toggle ซ่อนจากพอร์ต
5. `institutions` + `/join/:code` (login-redirect กลับมา)
6. `/p/:slug` public — respect visibility + OG tags (react-helmet)

### ✅ ผ่านเมื่อ
- [ ] ใบที่ออกก่อนสมัครโผล่ใน documents หลังยืนยันอีเมล
- [ ] ดาวน์โหลดต้นฉบับ → อัปเข้า verify (curl) = `verified`; ไฟล์ส่งออก PNG = `unverified` (พฤติกรรมถูกต้องตามออกแบบ และ UI มีคำเตือนบอกไว้)
- [ ] `/p/:slug` ใน incognito เห็นเฉพาะที่ public; ใบที่ toggle ซ่อนไม่โผล่
- [ ] จอ 375px ทุกหน้าไม่พัง; wizard สมัคร: ปิดแท็บกลางทางแล้วกลับมา ระบบถามกู้ร่างและข้อมูลอยู่ครบ

---

## Phase 6 — Frontend โซนสถาบัน (4–5 วัน)

ลำดับ:
1. `/institution/register` **wizard 4 ขั้น (8.2)** + อัปหลักฐานผ่าน upload-file → หน้ารอสถานะ + reject_reason + ยื่นใหม่
2. `dashboard` + banner ตามสถานะ; switcher กรณีสังกัดหลายสถาบัน
3. `info` (แก้ข้อมูล + โลโก้)
4. **`templates`** — หน้าใหญ่สุด เผื่อ 1.5 วัน: **wizard 5 ขั้น (8.2)** อัปพื้นหลัง → canvas (แนะนำ `react-konva`) ลากวาง field (ชื่อผู้รับ, กิจกรรม, วันที่, ผู้ลงนาม, QR) → เก็บ layout jsonb → ปุ่มพรีวิว (เรียก render-certificate โหมด preview คืน PDF ไม่บันทึก) → เทียบตรงกับของจริง
5. `members` + invitations (สร้าง code/ลิงก์, ตาราง, เปลี่ยน role, อนุมัติคำขอ, โอน owner + reauth)
6. `issue` เดี่ยว — **wizard 6 ขั้น (8.2)** + draft ลง DB (ตาราง drafts)
7. `issue` CSV — **wizard 6 ขั้น (8.2)**: ตัวอย่างไฟล์+อัป → ตรวจ/แก้ inline → เทมเพลต+พรีวิว → ตรวจทาน → OTP → progress Realtime
8. `issued` (filter + ตาม member_role) / `revoke` (multi-select + เหตุผล + reauth) / `audit`

### ✅ ผ่านเมื่อ
- [ ] issuer เห็นเฉพาะใบตัวเอง, ปุ่ม revoke ใบคนอื่น disabled และ API ปฏิเสธจริง (ทดสอบ curl ข้าม UI)
- [ ] พรีวิว template ตรงกับ PDF จริง (ตำแหน่ง/ฟอนต์)
- [ ] batch 50 ผ่าน UI มี progress วิ่ง realtime; แถว fail แสดงเหตุผล + retry
- [ ] สถาบัน pending มองเห็นทุกเมนูแต่ issue ถูกล็อก + banner อธิบาย

---

## Phase 7 — Public + Admin (3 วัน)

1. Public home + search (pg_trgm ผ่าน rpc) + การ์ดสถาบัน/สมาชิก
2. `/verify` — 2 tabs (อัปไฟล์ / ใส่รหัส-ลิงก์) + Turnstile + แสดง 4 สถานะพร้อมสี/ไอคอน + รายละเอียด (สถาบัน, ผู้ลงนาม, วันที่, expires) + tx/IPFS links; `/verify/:id` เปิดจาก QR
3. `/institution/:id` public + `/privacy` `/terms` (🤖 ร่างเนื้อหา PDPA ให้ 👤 ตรวจ)
4. Admin: `requests` (checklist + bulk approve/reject + เหตุผล) → `institutions` (ระงับ = revokeIssuer บนเชน) → `users` (ระงับ/ลบ + reauth) → `admins` + `system` (super_admin: config, สถานะ RPC/IPFS/wallet balance, ปุ่ม test connection)
5. **`/admin/logs` ศูนย์ Log และรายงาน** (สเปค 12.14, โค้ด 15.15): API route `export-report` + bucket `exports` ก่อน → `<DataTable>` กลาง → tabs 8 หมวด + filters → modal export (CSV/XLSX/PDF) → tab สรุปภาพรวม + ปุ่มรายงานประจำเดือน PDF

### ✅ ผ่านเมื่อ
- [ ] มือถือจริงสแกน QR จาก PDF → เปิด `/verify/:id` เห็น ✅ ไม่ต้อง login
- [ ] ระงับสถาบัน → verify ใบเก่าของสถาบัน = ❌ ภายใน 1 นาที
- [ ] platform_admin มองไม่เห็นเมนู admins/system และเข้า URL ตรงโดน `/403`
- [ ] Turnstile ล้มเหลว → verify ถูกปฏิเสธพร้อมข้อความ
- [ ] Logs: export หมวด audit เป็นทั้ง 3 รูปแบบ — CSV เปิดใน Excel ภาษาไทยไม่เพี้ยน, XLSX หัวตาราง freeze, PDF มีหัวรายงาน+เลขหน้า; การ export โผล่ใน audit_logs เอง; รายงานประจำเดือน PDF สร้างได้ใน 1 คลิก

---

## Phase 8 — Notifications + Settings + เก็บ UX (2 วัน)

1. กระดิ่ง navbar + badge + dropdown 10 รายการล่าสุด + Realtime subscribe + `/notifications` (mark all read)
2. `settings`: เปิดใช้ 2FA ครั้งแรกเป็น wizard 3 ขั้น, notify_email toggle, logout ทุกอุปกรณ์, export data, **delete account เป็น wizard 3 ขั้น (8.2)**
3. ไล่เก็บ: audit ทุก mutation ในแอปเทียบกับรายการบังคับใน **8.1** — ต้องมี toast/modal ครบ, ข้อความ fail อ่านรู้เรื่องโดยคนไม่ใช่สายเทคนิค (ทดสอบกับคนจริง 1 คน เช่น เพื่อน/ครอบครัว), รัน lint ตรวจ error code ↔ messages.ts ครบกัน, ทุก list มี empty state ภาษาไทย, error boundary + Sentry init, OG tags ทุกหน้า public, favicon/logo, title ต่อหน้า
4. Lighthouse ทุกหน้า public ≥ 85 (แก้รูป/lazy จนผ่าน)
5. **Design review รอบสุดท้าย** (`DESIGN_SYSTEM.md` §7, §10): ไล่ทุกหน้าเช็ก — คอนทราสต์ AA, โฟกัสคีย์บอร์ดเห็นครบ, ไม่มี hex ลอยนอก token, ตราสถานะแสดงทุกที่ที่มีเอกสาร, `prefers-reduced-motion` ทำงาน, print style ของ `/verify/:id` สะอาด, และตัดของที่ไม่จำเป็นออกจากแต่ละหน้า 1 อย่าง

### ✅ ผ่านเมื่อ
- [ ] 2 แท็บ: ออกใบแท็บสถาบัน → กระดิ่งแท็บนักเรียนเด้ง ≤ 3 วิ
- [ ] เปิด `/verify/:id` แล้วตราประทับขึ้นภายใน 1 วิ + พิมพ์หน้าจอออกมาอ่านรู้เรื่องขาวดำ
- [ ] สุ่ม 5 action สำคัญ (อัปโหลด fail, ออกใบสำเร็จ, เพิกถอน, แชร์, ลบบัญชี) → ทุกอันมี popup แจ้งผล และข้อความ fail ไม่มีศัพท์เทคนิคโผล่
- [ ] ปิด notify_email แล้วไม่ได้เมลออกใบ แต่ security alert ยังมา
- [ ] Sentry จับ error ทดสอบ (โยน error ปลอม) ขึ้น dashboard

---

## Phase 9 — Testing + การทดลองเก็บผลลงเล่ม (3–4 วัน)

### 9.1 Automated 🤖
1. Playwright: `e2e/main-flow.spec.ts` — สมัคร(mock OTP ผ่าน admin API)→สมัครสถาบัน→อนุมัติ→ออกใบ→นักเรียนเห็น→public verify→revoke→❌; รันกับ Supabase dev
2. Vitest: hooks (useAuth), utils (hash, csv validate), components ฟอร์มหลัก
3. Security suite: ขยาย `test-rls.ts` เป็น matrix ทุก role × ตาราง; edge no-JWT/role ผิด; OTP ผิด 3 ครั้ง; rate limit verify ยิง 40 ครั้ง → 429
4. CI **15.10** เขียวบน GitHub

### 9.2 การทดลอง (ผลลง `docs/test-results.md` เป็นตาราง + กราฟ PNG) 🤖 รัน script, 👤 ตรวจ
| การทดลอง | script | ตัวชี้วัด |
|---|---|---|
| ออกใบเดี่ยว ×30 | `bench/issue-single.ts` | เวลารวม + แยก render/hash/IPFS/tx, gas |
| batch 10/50 vs เดี่ยว | `bench/issue-batch.ts` | gas/ใบ, เวลา/ใบ |
| verify ×100 | `bench/verify.ts` | avg, p95 |
| ปลอมแปลง 5 แบบ (แก้ byte, re-save, print-to-pdf, แปลง png→pdf, บีบอัด) | `bench/tamper.ts` | ต้อง unverified 5/5 |
| revoke propagation ×10 | `bench/revoke.ts` | เวลา tx→UI เปลี่ยน |
| Lighthouse public ×3 หน้า | CI artifact | ≥ 85 |

### ✅ ผ่านเมื่อ: CI เขียว, ตาราง+กราฟครบ, สรุปผลภาษาไทย 1 ย่อหน้าต่อการทดลอง (ก๊อปลงเล่มได้)

---

## Phase 9.5 (Optional, ~0.5–1 วัน) — เปิดโหมด Wallet เสียเงิน

ทำเมื่อ 👤 ต้องการทดสอบ/สาธิตโหมดเสียเงินจริง (ทั้งคู่มี free tier ทดสอบได้โดยยังไม่จ่าย):
1. 👤 AWS: สร้าง KMS key + IAM user ตาม `docs/setup-kms.md` (🤖 เขียนให้ตอน Phase 3) → ใส่ secrets
2. 🤖 ตั้ง `wallet_provider = local_kms` → รัน `test-wallet-provider.ts` → สมัคร user ใหม่ → wallet แถวใหม่ provider = local_kms; user เก่ายังใช้ local_aes ได้ปกติ
3. 🤖 `migrate-wallet` ย้าย user ทดสอบ 1 คน aes→kms → ออกใบ/verify ยังทำงานปกติ
4. (ถ้าเลือกลอง WaaS) 👤 สมัคร Web3Auth free tier + ตั้ง custom verifier ตาม `docs/setup-waas.md` → 🤖 implement `waas.ts` จริงจาก stub → ทดสอบ create
5. 🤖 บันทึกผลเปรียบเทียบ (เวลา create/sign ของแต่ละ provider) ลง `docs/test-results.md` — ใช้เป็นการทดลองเพิ่มในเล่มได้

### ✅ ผ่านเมื่อ: ระบบรันโดยมี wallet ต่าง provider ปนกัน และ issue/verify ผ่านทุกแบบ

---

## Phase 10 — Production + เอกสาร + ซ้อมเดโม (2–3 วัน)

1. 👤 สร้าง `certchain-prod` (Supabase), Resend verify โดเมนจริง (ถ้ามี), Turnstile เพิ่มโดเมน prod
2. 🤖 deploy contract ใหม่ (prod) + verify; migrate + seed super_admin prod; Vercel env (prod) ของ certchain-api; Vercel: import repo, root `apps/web`, env prod, deploy
3. 🤖 smoke test บน prod: สมัคร→ออกใบ→verify→revoke (บัญชีทดสอบ)
4. 🤖 เอกสาร: `docs/architecture.md`, `er-diagram.md`, `use-case.md`, `sequence-issue.md`, `sequence-verify.md` (Mermaid), `api.md` (ทุก API route: input/output/สิทธิ์/error codes), `README.md` ติดตั้งจากศูนย์, อัปเดต `DECISIONS.md` ปิดท้าย
5. 👤 ซ้อมเดโม 10 นาทีตามสคริปต์ (🤖 เขียน `docs/demo-script.md`): login สถาบัน→ออกใบสด→สแกน QR ด้วยมือถือ→โชว์ Etherscan/IPFS→revoke→refresh เป็น ❌; เตรียม fallback: วิดีโอบันทึกเดโม + ใบที่ออกไว้ล่วงหน้า กัน RPC/faucet ล่มวันจริง

### ✅ ผ่านเมื่อ: เดโมจบบน URL prod โดยไม่แตะ localhost; `docs/` ครบทุกไฟล์; วิดีโอ fallback ถ่ายแล้ว

---

## เวลารวม + Buffer

| ช่วง | เต็มเวลา |
|---|---|
| P0–P2 ฐานราก + contract | ~1 สัปดาห์ |
| P3–P4 backend | ~1 สัปดาห์ |
| P5–P7 frontend | ~2 สัปดาห์ |
| P8–P10 เก็บงาน + ทดลอง + prod | ~1.5 สัปดาห์ |
| **รวม** | **~5.5–6.5 สัปดาห์** (part-time ×2) |

ปัญหาพบบ่อย + ทางออกแรกที่ควรลอง:
- OTP ไม่เข้าเมล → เช็ก spam, เช็ก SMTP creds, ดู Auth logs ใน Dashboard
- ฟอนต์ไทยเป็นสี่เหลี่ยมใน PDF → ตรวจว่า embedFont ด้วยไฟล์ ttf จริง ไม่ใช่ fallback, `subset:false`
- หน้าเว็บว่าง/ข้อมูลไม่มา ทั้งที่ API ปกติ → 90% คือ RLS; ดู error ใน network tab แล้วไล่ policy
- tx ค้าง pending นาน → nonce ชน; รัน reconcile, เช็ก `system_wallet_state.next_nonce` เทียบ `getTransactionCount`
- faucet ไม่ให้ ETH → ใช้หลาย faucet / ขอเพื่อน / mining faucet ของ pk910
- ติดปัญหาเดียวเกินครึ่งวัน → 🤖 หยุด สรุปสิ่งที่ลองแล้ว เสนอทางเลือกให้ 👤 ตัดสิน

## กติกาเมื่อแผนไม่ตรงความจริง
- เสร็จเร็ว → ยืนยันแล้วไปต่อได้เลย
- งานใหญ่กว่าคิด → แจ้ง + เสนอ: แตก Phase ย่อย / ลด scope / ย้ายไป optional
- spec ใน PROJECT_PLAN.md ขัดกับของจริง → หยุด, แจ้ง, แก้ PROJECT_PLAN.md ให้ตรงก่อนแล้วค่อยทำต่อ (ไฟล์ spec ต้องจริงเสมอเพราะใช้เขียนเล่ม)
- ทุกการเบี่ยงจากแผน → บันทึกท้าย `DECISIONS.md`
