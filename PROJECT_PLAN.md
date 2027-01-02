# CertChain — Web Application for Digital Portfolios and Electronic Certificates on Blockchain

> **⚠️ อัปเดต 2026-09-30 (DECISIONS D-001):** หลังบ้านเปลี่ยนจาก Supabase Edge Functions (Deno) เป็น **Node.js API บน Vercel (`apps/api`)** — ถ้าเจอคำเดิมในเอกสาร ให้แปลงตามตารางนี้
>
> | คำเดิม | ใช้จริง |
> |---|---|
> | Edge Function `xxx` | ⇒ route `POST /api/xxx` ใน `apps/api/src/routes/xxx.ts` (deploy ผ่านฟังก์ชันเดียว `api/[...route].ts`, D-048) |
> | `supabase/functions/_shared/*` | ⇒ `apps/api/src/lib/*` |
> | `Deno.env.get("X")` | ⇒ `process.env.X` |
> | `Deno.readFile(...)` | ⇒ `fs.promises.readFile(...)` |
> | `supabase functions serve` | ⇒ `pnpm -C apps/api dev` (`vercel dev`) |
> | `supabase functions deploy` / `supabase secrets set` | ⇒ deploy Vercel project `certchain-api` / Vercel Environment Variables |
> | `EdgeRuntime.waitUntil(p)` | ⇒ `waitUntil(p)` จาก `@vercel/functions` |
> | `supabase.functions.invoke("xxx", …)` | ⇒ `apiFetch("/api/xxx", …)` ใน `apps/web/src/lib/api.ts` |
> | pg_cron เรียก Edge Function | ⇒ pg_cron + `net.http_post` เรียก `/api/cron/xxx` พร้อม header `X-Cron-Secret` |

> **สถานะเอกสาร: แนวทางคร่าว ๆ (living document) — ไม่ใช่ข้อบังคับตายตัว** ปรับเปลี่ยนได้ตามหน้างานจริง ทั้ง schema, โค้ดตัวอย่าง, ไลบรารี, ลำดับงาน หากพบวิธีที่ดีกว่าหรือของจริงไม่ตรงกับที่เขียนไว้ ให้ยึดหลักการ (สถาปัตยกรรมแยกชั้น, ความปลอดภัย, ตรวจสอบได้บนเชน) มากกว่ายึดรายละเอียดตามตัวอักษร — เงื่อนไขเดียวคือ เมื่อเบี่ยงจากเอกสาร ให้แจ้งผู้ใช้ + อัปเดตไฟล์นี้ให้ตรงกับของจริง (ตามกติกาหัวข้อ 14) เพราะไฟล์นี้ใช้เขียนเล่มปริญญานิพนธ์
> เอกสารนี้เป็น spec สำหรับให้ Claude Code สร้างระบบต่อ อ่านทั้งไฟล์ก่อนเริ่มเขียนโค้ด
> **สวมบทบาทตามหัวข้อ 14 (Senior Full-stack / Blockchain Engineer) ตลอดการทำงาน**
> ทำทีละ Phase ตามลำดับในหัวข้อ 13 โดยนำข้อกำหนดในหัวข้อ 12 ไปใส่ใน Phase ที่เกี่ยวข้อง และหยุดถามผู้ใช้เมื่อเจอจุดที่ต้องตัดสินใจ (มีระบุ `ASK USER`)

---

## 0. รายการตัดสินใจที่ต้องตอบก่อนเริ่ม (Claude Code ถามทีเดียวตอน Phase 0)

| # | เรื่อง | ตัวเลือก | แนะนำ |
|---|---|---|---|
| 1 | โมเดล login | A) passwordless OTP ล้วน / B) รหัสผ่าน + OTP | B สำหรับทุก role (คุ้นเคยกว่า) |
| 2 | ผู้ส่งอีเมล | Resend / SendGrid / Brevo | Resend |
| 3 | Wallet model | custodial (system wallet ส่ง tx แทน) / issuer เซ็นเอง | custodial |
| 4 | `issueBatch` ใน contract | มี / ไม่มี | มี (ใช้ทดลอง gas ในเล่ม) |
| 5 | เก็บ `expires_at` บนเชน | มี / ไม่มี | ไม่มี (DB + PDF พอ) |
| 6 | Rate limit | ตาราง Postgres / Upstash Redis | Postgres (ไม่เพิ่ม service) |
| 7 | Hosting web | Vercel / Netlify | Vercel |
| 8 | Chain | Sepolia / Polygon Amoy | Sepolia |
| 9 | Virus scan | magic bytes เท่านั้น / ClamAV | magic bytes (Phase 6 ค่อยเพิ่ม) |

ถ้าผู้ใช้ไม่ตอบ ให้ใช้ค่า "แนะนำ" แล้วแจ้งให้ทราบ

---

## 1. ภาพรวมระบบ

เว็บแอปพลิเคชันแฟ้มสะสมผลงาน (e-Portfolio) และระบบออก/ตรวจสอบเกียรติบัตรอิเล็กทรอนิกส์
โดยบันทึก hash ของเอกสาร + CID ของไฟล์บน IPFS ลง Smart Contract บน Ethereum testnet
เพื่อป้องกันการปลอมแปลง และให้บุคคลภายนอกตรวจสอบได้โดยไม่ต้องลงทะเบียน

### บทบาทผู้ใช้ — แบ่ง 2 แกน

ระบบแยก **บทบาทในระบบ (platform role)** ออกจาก **บทบาทในสถาบัน (membership role)** เพราะครู/อาจารย์ไม่ใช่บัญชีอิสระแต่สังกัดสถาบัน และสถาบันหนึ่งมีผู้ดูแลได้หลายคน

#### แกนที่ 1 — Platform role (`profiles.role`)
| ระดับ | role | ใคร | สิ่งที่ทำได้ |
|---|---|---|---|
| User | `learner` | นักเรียน, นักศึกษา (แยกด้วย `education_level`: `secondary` / `higher`) | โปรไฟล์+ความเป็นส่วนตัว, อัปโหลดผลงานเอง (ไม่ขึ้นเชน), รับ/ดูเกียรติบัตรที่สถาบันออกให้, แชร์ลิงก์, ดาวน์โหลด PDF/PNG/JPG, เข้าร่วมสถาบันเพื่อให้ค้นหาชื่อได้ |
| User | `educator` | ครู, อาจารย์ | **เป็นได้ทั้งสองอย่าง**: มีพอร์ตของตัวเอง (ใบอบรม/ผลงานวิชาการ) และถ้าสถาบันให้สิทธิ์ `issuer` จะออกเกียรติบัตรในนามสถาบันได้ |
| Admin ระดับสถาบัน | `institution_admin` | เจ้าหน้าที่ทะเบียน/ฝ่ายกิจการ ผู้สมัครบัญชีสถาบัน | จัดการข้อมูลสถาบัน+โลโก้, เชิญ/ถอดสมาชิก (ครู/นักเรียน), ให้/ถอนสิทธิ์ issuer, ออกและเพิกถอนใบทุกใบของสถาบัน, รายงานทั้งสถาบัน |
| Admin ระดับระบบ | `platform_admin` | ทีมดูแลระบบ | Dashboard สถิติ, อนุมัติ/ปฏิเสธ/ระงับสถาบัน (approve หลายรายการ), จัดการสมาชิก (ระงับ/ลบ), ดู audit log — สร้างโดย super_admin เท่านั้น |
| Super admin | `super_admin` | ผู้พัฒนา/เจ้าของระบบ (1–2 คน) | ทุกอย่างของ platform_admin + สร้าง/ลบ platform_admin, จัดการ system wallet และ contract address, ตั้งค่าระบบ (SMTP, rate limit), ลบข้อมูลถาวร — สร้างจาก seed เท่านั้น บังคับ 2FA |
| — | `public` (ไม่ login) | บุคคลทั่วไป/นายจ้าง | หน้าแรก+ค้นหา, ดูโปรไฟล์ที่แชร์, ตรวจสอบเอกสารผ่านลิงก์/อัปโหลดไฟล์ |

#### แกนที่ 2 — Membership role ในสถาบัน (`institution_members.member_role`)
| member_role | ใคร | สิทธิ์ |
|---|---|---|
| `owner` | คนที่สมัครสถาบัน | = institution_admin ของสถาบันนี้, โอน owner ได้ |
| `admin` | institution_admin คนอื่นที่ owner เพิ่ม | เหมือน owner ยกเว้นลบสถาบัน/โอน owner |
| `issuer` | ครู/อาจารย์ที่ได้รับสิทธิ์ออกใบ | ออกใบในนามสถาบัน, เพิกถอนได้เฉพาะใบที่ตัวเองออก, ดูรายการที่ตัวเองออก |
| `member` | ครู/อาจารย์/นักเรียนที่สังกัด | ไม่มีสิทธิ์ออกใบ; ชื่อปรากฏในรายชื่อสถาบันให้ค้นหาตอนออกใบ |

การเข้าร่วมสถาบัน: institution_admin สร้าง **ลิงก์/รหัสเชิญ** (ระบุ member_role ล่วงหน้า, หมดอายุได้) หรือผู้ใช้กด "ขอเข้าร่วม" แล้วรออนุมัติ

#### Permission Matrix (สรุป)
| การกระทำ | learner | educator | inst_admin | platform_admin | super_admin |
|---|---|---|---|---|---|
| จัดการพอร์ต/โปรไฟล์ตัวเอง | ✅ | ✅ | ✅ | – | – |
| ออกใบในนามสถาบัน | – | ✅ (เฉพาะ `issuer`) | ✅ | – | – |
| เพิกถอนใบ | – | เฉพาะที่ตัวเองออก | ทุกใบของสถาบัน | – | – |
| จัดการสมาชิก/สิทธิ์ในสถาบัน | – | – | ✅ | – | – |
| แก้ข้อมูลสถาบัน | – | – | ✅ | ✅ | ✅ |
| อนุมัติ/ระงับสถาบัน | – | – | – | ✅ | ✅ |
| ระงับ/ลบบัญชีผู้ใช้ | – | – | – | ✅ | ✅ |
| ดู audit log ทั้งระบบ | – | – | เฉพาะสถาบัน | ✅ | ✅ |
| สร้าง/ลบ platform_admin | – | – | – | – | ✅ |
| จัดการ system wallet / contract / config | – | – | – | – | ✅ |

**หมายเหตุสำหรับเล่ม:** โครงร่างเดิมมี 4 กลุ่ม (นักเรียน/สถาบัน/เจ้าหน้าที่/บุคคลทั่วไป) การเพิ่ม educator และแยก super_admin เป็นการขยายจากโครงเดิม ควรแจ้งอาจารย์ที่ปรึกษาเป็นการปรับปรุง

### สถานะเอกสาร (แสดงในหน้าตรวจสอบ)
- ✅ `verified` — พบบนเชน, สถาบันผู้ออกได้รับการอนุมัติ, ยังไม่ถูกเพิกถอน
- ❓ `unverified` — ไฟล์ที่นักเรียนอัปเอง / ไม่พบบนเชน
- ❌ `revoked` — สถาบันเพิกถอนแล้ว
- ⚠️ `expired` — ถูกต้องบนเชน แต่เลยวันหมดอายุที่สถาบันกำหนด
- (ภายใน) `unclaimed` — ออกแล้วแต่ผู้รับยังไม่มีบัญชี; public verify ยังเห็นเป็น ✅

---

## 2. Tech Stack

**ยืนยันแน่นอน:** React + TypeScript (frontend) | **เลือกใช้ช่วงแรก เปลี่ยนภายหลังได้ตามกติกา 2.2:** Supabase, Sepolia, Pinata

| ส่วน | เทคโนโลยี |
|---|---|
| Frontend | React 18 + TypeScript + Vite, React Router v6, TanStack Query, Tailwind CSS, shadcn/ui, react-hook-form + zod |
| Backend / API | Node.js + TypeScript (`apps/api`) รันเป็น Vercel Functions — ตรวจ JWT ของ Supabase, เขียน DB ด้วย service role |
| DB / Auth / Storage | Supabase (PostgreSQL + Auth + Storage), cron ด้วย pg_cron + pg_net |
| Blockchain | Solidity ^0.8.20, Hardhat, ethers.js v6, เครือข่าย **Sepolia** (fallback: Polygon Amoy) |
| IPFS | Pinata (pinFileToIPFS API) — ใช้เก็บหลักฐานถาวร; เว็บเปิดไฟล์จากสำเนาใน Supabase Storage (D-098) |
| Wallet | ระบบสร้าง wallet ให้ผู้ใช้ทุกคนอัตโนมัติ (custodial) แต่ **transaction ทั้งหมดถูกส่งโดย system wallet** (backend เป็นคนจ่าย gas) — ผู้ใช้ไม่ต้องมี MetaMask |
| Hash | SHA-256 ของไฟล์ต้นฉบับ (คำนวณใน `apps/api`) |
| Export | jsPDF + html2canvas สำหรับดาวน์โหลด PDF/PNG/JPG |


### 2.1 ค่าใช้จ่าย: ทุกอย่างเป็น Free Tier ถาวร (ไม่ใช่ trial)

| Service | เงื่อนไขฟรี | ข้อจำกัด/ข้อควรระวัง |
|---|---|---|
| Sepolia testnet | ฟรีตลอดไป (testnet ETH ไม่มีมูลค่า ขอจาก faucet) | faucet ให้จำกัดต่อวัน — ตุน ETH ล่วงหน้าก่อนวันเดโม |
| Supabase | Free tier ถาวร: DB 500MB, Storage 1GB, Auth ไม่จำกัด user | ⚠️ **project pause อัตโนมัติหากไม่มี activity 7 วัน** — ตั้ง cron ภายนอก (เช่น GitHub Actions ping รายวัน) หรือกด restore ใน dashboard; สัปดาห์ก่อนสอบเข้าไปเช็กเสมอ |
| Pinata | ฟรีถาวร 500 pins / 1GB | เกินค่อยย้าย web3.storage หรือ unpin ของทดสอบ |
| Alchemy RPC | ฟรีถาวร (300M compute units/เดือน) | เหลือเฟือสำหรับงานนี้ |
| Resend | ฟรีถาวร 3,000 ฉบับ/เดือน (100/วัน) | ยังไม่มีโดเมน → ส่งได้เฉพาะอีเมลผู้สมัครเอง (พอสำหรับ dev) |
| Vercel / Turnstile / GitHub Actions / Sentry | ฟรีถาวรทุกตัว (hobby/dev tier) | — |

**งบรวมทั้งโปรเจกต์: 0 บาท** (ยกเว้นซื้อโดเมนเองถ้าอยากได้ ~350–500 บาท/ปี — ไม่บังคับ)

### 2.2 การออกแบบเผื่อเปลี่ยนหลังบ้าน (Portability Rules)

Frontend คือ React + TypeScript **ยืนยันแล้วไม่เปลี่ยน** ส่วนหลังบ้าน (DB/API/chain) อาจเปลี่ยนได้ในอนาคต ดังนั้นบังคับกติกาต่อไปนี้ตั้งแต่แรกเพื่อให้ถอดเปลี่ยนได้โดยแก้น้อยที่สุด:

1. **ห้าม component เรียก `supabase` ตรง ๆ** — ทุกการอ่าน/เขียนข้อมูลผ่านชั้น `apps/web/src/services/` เท่านั้น (เช่น `services/certificates.ts` มี `listMyCertificates()`, `issueCertificate()`) โดย component/hook รู้จักแค่ interface ของ service ไม่รู้ว่าเบื้องหลังคือ supabase-js หรือ REST — วันหลังเปลี่ยนหลังบ้านแก้แค่โฟลเดอร์นี้
2. **Type กลางไม่ผูกกับ Supabase** — สร้าง domain types ใน `src/types/domain.ts` (Certificate, Institution, Profile ฯลฯ) แล้ว map จาก generated DB types ในชั้น service; ห้าม import `Database` type เข้าไปใน component
3. **Auth ผ่าน `useAuth()` เท่านั้น** — เปลี่ยน auth provider = เขียน `useAuth` ใหม่ตัวเดียว
4. **Chain logic รวมที่เดียว** — ฝั่ง server อยู่ใน `apps/api/src/lib/chain.ts`, ฝั่ง client มีแค่การแสดง tx link; เปลี่ยนเชน (เช่น Sepolia → Polygon Amoy → เชนอื่นที่ EVM-compatible) = เปลี่ยน RPC URL + deploy ใหม่ + อัปเดต `contract_address` ใน config ไม่ต้องแก้โค้ดส่วนอื่น (contract เป็น Solidity มาตรฐาน ใช้ได้ทุก EVM chain)
5. **Business rules อยู่ฝั่ง server** — `apps/api` แยก logic เป็นฟังก์ชัน pure (`src/logic/`) ออกจาก HTTP layer (`api/*.ts` + `src/lib/handler.ts`) เพื่อ test ได้และย้าย framework ได้โดยไม่แตะ logic
6. **SQL เป็น PostgreSQL มาตรฐาน** — migration ไม่ใช้ feature เฉพาะ Supabase เกินจำเป็น (ยกเว้น RLS + auth.uid() ซึ่งถ้าย้ายออกจะแทนด้วย middleware ตรวจสิทธิ์ใน API แทน — ระบุไว้ใน docs/architecture.md ว่าจุดไหนต้องแทนด้วยอะไร)
7. บันทึกทุกจุดที่ผูกกับ vendor ไว้ใน `docs/architecture.md` หัวข้อ "Vendor coupling map" เพื่อให้การประเมินค่าใช้จ่ายการย้ายทำได้ทันที (และใช้ตอบกรรมการได้ว่าออกแบบเผื่ออนาคต)

ทางเลือกหลังบ้านที่ประเมินไว้แล้วหากต้องย้าย (ทั้งหมดฟรี): self-host Supabase (Docker บนเครื่องตัวเอง — โค้ดเดิมใช้ได้ 100%), PocketBase (เบาสุด แต่ต้องเขียน auth/สิทธิ์ใหม่), Node.js + Express + PostgreSQL (อิสระสุด งานเยอะสุด), Firebase (ฟรีถาวรแต่เป็น NoSQL — ต้อง redesign schema จึง**ไม่แนะนำ**) — การย้ายจริงถือเป็นงานอนาคต ไม่อยู่ในขอบเขต thesis

### 2.3 แผนอัปเกรดแบบเสียเงิน (เมื่อระบบใช้งานจริง/มีผู้ใช้จำนวนมาก)

> ช่วงทำ thesis ใช้ฟรีทั้งหมดพอ — ตารางนี้คือ "ถ้าจะจ่าย จ่ายตัวไหนก่อนถึงคุ้ม" เรียงตามลำดับความคุ้มค่า และใช้เขียนในเล่มบท "แนวทางพัฒนาต่อ/การนำไปใช้จริง" ได้

| ลำดับ | Service | แพลน | ราคา (~) | ได้อะไรเพิ่ม | ควรจ่ายเมื่อ |
|---|---|---|---|---|---|
| 1 | **Supabase Pro** | Pro | $25/เดือน | ❗ไม่ pause อัตโนมัติ, DB 8GB, Storage 100GB, daily backup 7 วัน + PITR (เสริม), support | เปิดใช้จริงวันแรก — ตัวแรกที่ควรจ่ายเพราะ free tier pause คือความเสี่ยงเดียวที่ทำระบบล่มจริง |
| 2 | **โดเมน + อีเมลโดเมน** | เช่น .com/.ac.th | ~350–600 บาท/ปี | ความน่าเชื่อถือ (สำคัญมากกับระบบใบรับรอง), ปลดล็อก Resend ส่งหาใครก็ได้ | ก่อนให้สถาบันจริงใช้ |
| 3 | **Alchemy Growth** หรือ RPC เฉพาะ | Growth | $49/เดือน (จ่ายตามใช้) | ปริมาณ request สูงขึ้น, อัตราความพร้อมใช้งานดีขึ้น, webhook เชนเหตุการณ์ | เมื่อ verify ต่อวันเยอะจน free CU ไม่พอ (นานมากกว่าจะถึง) |
| 4 | **Pinata Picnic** | Picnic | $20/เดือน | 1TB, dedicated gateway (เร็ว+custom domain), ไม่จำกัดจำนวน pin | ใบรับรองเกิน ~500 ไฟล์ |
| 5 | **Resend Pro** | Pro | $20/เดือน | 50K อีเมล/เดือน, หลายโดเมน | สถาบันออกใบ batch ใหญ่บ่อย (อีเมลแจ้งผู้รับต่อวันเกิน 100) |
| 6 | **Vercel Pro** | Pro | $20/เดือน | bandwidth มากขึ้น, ทีมหลายคน, analytics | traffic สาธารณะสูง (หน้า verify ถูกเปิดเยอะ) |
| 7 | **Sentry Team** | Team | $26/เดือน | error volume สูงขึ้น, alert ครบ | มีผู้ใช้จริงหลักพัน |
| 8 | **Mainnet / L2 จริง** | Polygon PoS หรือ Base | ค่า gas จริง ~0.1–1 บาท/ใบ (L2) | ใบรับรองอยู่บนเชนจริง น่าเชื่อถือระดับ production, ตรวจสอบได้ถาวรโดยสาธารณะ | เมื่อระบบพ้นสถานะต้นแบบ — **แนะนำ L2 (Polygon/Base) ไม่ใช่ Ethereum mainnet** เพราะ gas ถูกกว่าหลายร้อยเท่าโดย security ยังอิง Ethereum; โค้ดเดิม deploy ได้เลยตามกติกา 2.2 ข้อ 4 |

**ชุดแนะนำขั้นต่ำสำหรับใช้งานจริง (production จริงจัง):** Supabase Pro + โดเมน + L2 mainnet ≈ **$25–30/เดือน + gas ตามจำนวนใบ** — ที่เหลืออัปเกรดตามโหลดจริง ไม่ต้องจ่ายล่วงหน้า

สิ่งที่**ไม่ต้องจ่ายเลย**ไม่ว่ากรณีไหน: Hardhat/ethers (open source), GitHub (free พอ), Turnstile (ฟรีไม่จำกัด), shadcn/Tailwind (open source)

### 2.4 แผนอัปเกรดด้าน Wallet / Key Management (เสียเงินแต่ได้ security ระดับ production)

> โมเดลปัจจุบัน (custodial: private key เข้ารหัส AES-256-GCM เก็บใน DB, กุญแจอยู่ใน env) เหมาะกับ thesis และผู้ใช้ไม่ต้องรู้จัก wallet เลย — แต่จุดอ่อนคือถ้า `WALLET_ENC_KEY` + DB หลุดพร้อมกัน = key หลุดหมด ตารางนี้คือบันไดอัปเกรดเรียงจากถูก→แพง

| ลำดับ | แนวทาง | ตัวอย่าง service | ราคา (~) | ได้อะไร | เหมาะเมื่อ |
|---|---|---|---|---|---|
| 1 | **Cloud KMS ห่อกุญแจ** (envelope encryption) | AWS KMS / Google Cloud KMS | ~$1/key/เดือน + $0.03 ต่อ 10K requests (แทบฟรี) | `WALLET_ENC_KEY` ไม่อยู่ใน env อีกต่อไป — อยู่ใน HSM ของ cloud, ถอดรหัสได้เฉพาะ service ที่มี IAM role, มี audit log ทุกครั้งที่ใช้กุญแจ, หมุนกุญแจอัตโนมัติ | **ตัวแรกที่ควรทำเมื่อขึ้น production** — แก้จุดอ่อนใหญ่สุดด้วยเงินหลักสิบบาท/เดือน; โค้ดแก้แค่ `crypto.ts` (decrypt ผ่าน KMS API แทน env) |
| 2 | **Wallet-as-a-Service** (แทนการเก็บ key เอง 100%) | Privy / Web3Auth / thirdweb Wallets / Magic | มี free tier ระดับพัน MAU จากนั้น ~$70–100/เดือน หรือจ่ายต่อ wallet | key ถูกแบ่งเก็บแบบ MPC/TSS (ไม่มีใครถือ key เต็มใบ รวมทั้งเรา), ผู้ใช้ login ด้วยอีเมล/social ได้ wallet อัตโนมัติ, มี SDK recovery/export ให้ผู้ใช้ดึง key ไปถือเองได้ | อยากพ้นภาระ "เราถือ key แทนผู้ใช้" (ลดความเสี่ยงทางกฎหมาย/ความรับผิด) โดย UX ยังง่ายเท่าเดิม |
| 3 | **Account Abstraction (ERC-4337) + Paymaster** | Alchemy Account Kit + Gas Manager / Biconomy / Pimlico | ค่า infra ตามจำนวน operation (เริ่มฟรี) + gas ที่ sponsor | ผู้ใช้ได้ smart account ของตัวเองจริง ๆ, ระบบ sponsor gas ให้ผ่าน paymaster (แทน system wallet จ่ายแทนแบบตอนนี้), ตั้ง policy ได้ (เช่น sponsor เฉพาะ tx ออกใบ), กู้บัญชีแบบ social recovery ได้ | สถาปัตยกรรมระยะยาวที่ถูกต้องที่สุด: สถาบันเซ็นเองจริงบนเชน (non-repudiation เต็มรูป) โดยไม่ต้องมี ETH — เขียนลงเล่มเป็น future work ได้สวยมาก |
| 4 | **Enterprise custody / HSM เต็มรูป** | Fireblocks / Dfns / AWS CloudHSM | หลักหมื่น–แสนบาท/เดือน | MPC + policy engine + ประกัน + compliance ครบ | ระดับองค์กร/มีมูลค่าทรัพย์สินจริงบนเชน — เกินความจำเป็นของระบบใบรับรอง (บนเชนไม่มีทรัพย์สิน มีแต่ hash) |

**คำแนะนำ:** production จริงให้ทำข้อ 1 ทันที (KMS — ถูกมากแต่ปิดความเสี่ยงหลัก) แล้วประเมินข้อ 2 หรือ 3 ตามทิศทาง: ถ้าจุดขายคือ "ง่าย ไม่ต้องรู้จัก crypto" → ข้อ 2; ถ้าจุดขายคือ "สถาบันเป็นผู้ลงนามบนเชนจริง ตรวจสอบย้อนได้เต็มรูป" → ข้อ 3; ข้อ 4 ไม่จำเป็นสำหรับ use case นี้เพราะ wallet ของเราไม่ได้ถือทรัพย์สิน มีแต่สิทธิ์เซ็น

หมายเหตุ thesis: ในเล่มระบุได้ว่าออกแบบ `crypto.ts` และ `chain.ts` เป็นชั้นแยก (ตามกติกา 2.2) ทำให้อัปเกรดทั้ง 4 ทางโดยไม่แตะ business logic — เป็นคำตอบที่ดีเวลากรรมการถามเรื่อง "ถ้า key หลุดจะทำยังไง / ระบบนี้ปลอดภัยพอไหม"

### 2.5 Wallet รองรับ 2 โหมด: ฟรี (default) และเสียเงิน (สลับได้ด้วย config)

ระบบออกแบบให้มีชั้น **Wallet Provider Abstraction** ตั้งแต่แรก — ทุกส่วนของระบบเรียกผ่าน interface เดียว แล้วเลือก implementation ด้วย env `WALLET_PROVIDER` ทำให้เริ่มด้วยแบบฟรี และเปิดโหมดเสียเงินได้ภายหลัง **โดยไม่แก้ business logic แม้แต่บรรทัดเดียว** (และผู้ใช้เก่า/ใหม่ใช้คนละ provider ปนกันได้ เพราะบันทึก provider ต่อ wallet)

| โหมด | `WALLET_PROVIDER` | วิธีทำงาน | ค่าใช้จ่าย | สถานะในโปรเจกต์ |
|---|---|---|---|---|
| **Local + AES (default, ฟรี)** | `local_aes` | `ethers.Wallet.createRandom()` → เข้ารหัส AES-256-GCM ด้วย `WALLET_ENC_KEY` (env) → เก็บใน DB | 0 บาท | ✅ ทำจริงเต็มรูปใน Phase 3 |
| **Local + Cloud KMS (เสียเงินขั้นที่ 1)** | `local_kms` | เหมือนบน แต่กุญแจเข้ารหัสอยู่ใน AWS/GCP KMS (envelope encryption) — decrypt ผ่าน KMS API พร้อม audit log | ~$1/เดือน + เศษสตางค์ต่อ request | ✅ ทำจริงเป็น optional (Phase บวกเพิ่ม ~0.5 วัน) — มี free tier ของ AWS/GCP ให้ทดสอบได้จริง |
| **WaaS / MPC (เสียเงินขั้นที่ 2)** | `waas_web3auth` | สร้าง/เก็บ key ที่ผู้ให้บริการ (Web3Auth/Privy) แบบ MPC — DB เก็บแค่ address + external ref | free tier ระดับพัน MAU จากนั้น ~$70–100/เดือน | ✅ เตรียม interface + stub + เอกสารเชื่อมต่อไว้ให้ (implement จริงเมื่อสมัคร service — ใช้ free tier ของ Web3Auth ทดสอบได้) |

กติกา:
- ตาราง `wallets` เพิ่มคอลัมน์ `provider` และ `external_ref` (ดู migration 0003 ใน 15.12)
- `system_config.wallet_provider` กำหนดโหมดสำหรับ **wallet ใหม่**; wallet เดิมใช้ provider ที่บันทึกไว้ของตัวเองเสมอ
- มี API route `migrate-wallet` (super_admin) ย้าย wallet รายตัวจาก `local_aes` → `local_kms` (re-encrypt) ได้
- system wallet (ตัวจ่าย gas) ใช้โหมดเดียวกับที่ config — production แนะนำ `local_kms` เป็นอย่างน้อย
- ทุก provider ต้องผ่านชุดทดสอบเดียวกัน (`scripts/test-wallet-provider.ts`): create → address ถูก format → sign message → verify signature ตรง

ในเล่ม: หัวข้อนี้ใช้เขียนเป็น "การออกแบบเพื่อความยืดหยุ่นด้านการจัดการกุญแจ" พร้อมตารางเปรียบเทียบ security/cost ทั้ง 3 โหมด — เป็นผลงานเชิงสถาปัตยกรรมที่ชัดเจน

หมายเหตุสำหรับเล่มปริญญานิพนธ์: โครงร่างเดิมเขียน Node.js + MySQL → เปลี่ยนเป็น Supabase (PostgreSQL) + Node.js API (`apps/api` บน Vercel) แนวคิดเดียวกัน ต้องอัปเดตรูปที่ 1 และบทที่ 3

---

## 3. สถาปัตยกรรม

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

หลักการแยกข้อมูล
- ข้อมูลทั่วไป (ชื่อ, ประวัติ, ทักษะ, ไฟล์พอร์ตที่อัปเอง) → PostgreSQL + Supabase Storage
- ข้อมูลยืนยันความถูกต้อง (docHash, CID, issuer, studentId hash, revoked) → Smart Contract
- ไฟล์เกียรติบัตรที่สถาบันออก → IPFS (และ cache สำเนาใน Storage เพื่อแสดงผลเร็ว)

---

## 4. โครงสร้างโปรเจกต์ (monorepo)

```
certchain/
├── CLAUDE.md                  ← ชี้มาที่ไฟล์นี้
├── PROJECT_PLAN.md            ← ไฟล์นี้
├── apps/web/                  ← React + TS (Vite)
│   ├── src/
│   │   ├── app/router.tsx
│   │   ├── lib/supabase.ts
│   │   ├── lib/api.ts         ← apiFetch() เรียก apps/api
│   │   ├── features/
│   │   │   ├── auth/          (login/register แยก role)
│   │   │   ├── public/        (home, search, verify, shared profile)
│   │   │   ├── me/            (learner/educator: dashboard, profile, upload, documents, institutions, join)
│   │   │   ├── institution/   (register, dashboard, info, members, issue, issued, revoke, audit)
│   │   │   └── admin/         (dashboard, requests, institutions, users, audit, admins, system)
│   │   ├── components/        (shadcn/ui + shared)
│   │   └── types/database.ts  ← generate จาก supabase gen types
├── docs/                      ← Mermaid diagrams, api.md, contract.md, test-results.md
├── .github/workflows/ci.yml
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
├── contracts/                 ← Hardhat
│   ├── contracts/CertificateRegistry.sol
│   ├── test/CertificateRegistry.test.ts
│   ├── scripts/deploy.ts
│   └── hardhat.config.ts
└── .env.example
```

---

## 5. Database Schema (PostgreSQL / Supabase)
> **⚠️ ของจริงอยู่ที่ `supabase/migrations/` (อัปเดต 2026-10-06)** — SQL ด้านล่างคือร่างแรก ต่างจากของจริงตาม DECISIONS **D-010** และ Deviation Log วันที่ 2026-10-06: `current_role()`→`my_role()`, policy เจ้าหน้าที่เป็น select อย่างเดียว, สิทธิ์เขียนไคลเอนต์เปิดทีละคอลัมน์ด้วย `GRANT`, signup รับบทบาทได้แค่ learner/educator, ยังไม่มี policy อ่านสาธารณะและ storage policy; ภาพรวมอยู่ใน `docs/database.md`

สร้างเป็น migration `supabase/migrations/0001_init.sql`

```sql
-- ===== ENUMS =====
create type user_role as enum ('learner','educator','institution_admin','platform_admin','super_admin');
create type education_level as enum ('secondary','higher','other');
create type member_role as enum ('owner','admin','issuer','member');
create type member_status as enum ('pending','active','removed');
create type cert_status as enum ('pending','verified','revoked','failed');
create type inst_status as enum ('pending','approved','suspended');
create type profile_visibility as enum ('public','link_only','private');

-- ===== PROFILES (ทุก role) =====
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null,
  email text not null,
  first_name text,
  last_name text,
  avatar_url text,
  address text,
  bio text,
  skills text[] default '{}',
  university text,               -- optional ตอนสมัคร
  education_level education_level,   -- learner: secondary/higher
  position text,                 -- educator: ตำแหน่ง เช่น ครู, อาจารย์, ผศ.
  visibility profile_visibility not null default 'link_only',
  share_slug text unique,        -- ใช้ทำลิงก์แชร์ /p/:slug
  is_active boolean not null default true,
  last_seen_at timestamptz,      -- อัปเดตโดย apps/api (throttle 5 นาที) ใช้แสดงออนไลน์/ออฟไลน์ใน admin dashboard
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ===== INSTITUTIONS =====
create table institutions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id),   -- institution_admin คนแรก (โอนได้)
  name text not null,
  contact_email text,
  address text not null,          -- ใช้ยืนยันว่าสถาบันมีจริง
  website text,
  logo_url text,
  status inst_status not null default 'pending',
  wallet_address text unique,     -- issuer address ที่ลงทะเบียนบน contract
  approved_at timestamptz,
  approved_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- ===== INSTITUTION MEMBERS (ครู/อาจารย์/นักเรียนที่สังกัด + สิทธิ์) =====
create table institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  member_role member_role not null default 'member',
  status member_status not null default 'pending',   -- pending = ขอเข้าร่วม รออนุมัติ
  department text,
  invited_by uuid references profiles(id),
  joined_at timestamptz,
  created_at timestamptz default now(),
  unique (institution_id, user_id)
);
create index on institution_members (user_id);

-- ===== INVITATIONS (ลิงก์/รหัสเชิญเข้าสถาบัน) =====
create table invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  code text not null unique,            -- รหัส 8 ตัว หรือ token สำหรับลิงก์
  member_role member_role not null default 'member',
  email text,                           -- ถ้าระบุ = เชิญเฉพาะอีเมลนี้
  max_uses int default 1,
  used_count int default 0,
  expires_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- ===== WALLETS (custodial) =====
create table wallets (
  user_id uuid primary key references profiles(id) on delete cascade,
  address text not null unique,
  encrypted_private_key text not null,   -- AES-256-GCM, key จาก env WALLET_ENC_KEY
  created_at timestamptz default now()
);

-- ===== CERTIFICATES (ออกโดยสถาบัน; source of truth คือ chain, ที่นี่คือ cache) =====
create table certificates (
  id uuid primary key default gen_random_uuid(),
  cert_uid text not null unique,          -- keccak256 id ที่ใช้บน chain (hex)
  institution_id uuid not null references institutions(id),
  issued_by uuid references profiles(id),   -- ครู/อาจารย์/inst_admin ที่ออกใบ (แสดงบนใบ; บน chain issuer = wallet สถาบัน)
  student_id uuid references profiles(id),  -- ผู้รับใบ (learner หรือ educator ก็ได้) null ได้ถ้ายังไม่ match กับบัญชี
  student_email text,                       -- ใช้ match ภายหลัง
  activity_name text not null,
  description text,
  doc_hash text not null,                   -- sha256 hex ของไฟล์
  ipfs_cid text,
  file_url text,                            -- สำเนาใน Supabase Storage
  mime_type text,
  status cert_status not null default 'pending',
  tx_hash_issue text,
  tx_hash_revoke text,
  revoke_reason text,
  issued_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz default now()
);
create index on certificates (student_id);
create index on certificates (institution_id);
create index on certificates (doc_hash);

-- ===== PORTFOLIO ITEMS (นักเรียนอัปเอง ไม่ขึ้นเชน) =====
create table portfolio_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  title text,
  file_url text not null,
  mime_type text,
  doc_hash text,                    -- คำนวณไว้เผื่อไป verify กับ chain ภายหลัง
  is_public boolean default true,
  created_at timestamptz default now()
);

-- ===== VERIFICATION REQUESTS (คำขอยืนยันสถาบัน สำหรับ admin) =====
create table verification_requests (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  status inst_status not null default 'pending',
  note text,
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

-- ===== NOTIFICATIONS (in-app) =====
create type notif_type as enum (
  'cert_issued','cert_revoked','institution_approved','institution_rejected',
  'institution_suspended','new_verification_request','login_new_device','account_deleted',
  'invited_to_institution','join_request','join_approved','member_role_changed','issue_failed'
);
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type notif_type not null,
  title text not null,
  body text,
  link text,                    -- path ในแอป เช่น /me/documents/<id>
  is_read boolean not null default false,
  email_sent boolean not null default false,
  created_at timestamptz default now()
);
create index on notifications (user_id, is_read, created_at desc);

-- ===== LOGIN ATTEMPTS (rate limit / แจ้งเตือน login ใหม่) =====
create table login_events (
  id bigserial primary key,
  user_id uuid references profiles(id) on delete cascade,
  email text,
  ip inet,
  user_agent text,
  success boolean not null,
  created_at timestamptz default now()
);

-- ===== AUDIT LOG =====
create table audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,       -- 'issue','revoke','approve','suspend','delete_user'
  target_type text,
  target_id text,
  meta jsonb,
  created_at timestamptz default now()
);

-- ===== helpers =====
create or replace function current_role() returns user_role
language sql stable security definer as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function is_platform_staff() returns boolean
language sql stable security definer as $$
  select coalesce((select role in ('platform_admin','super_admin') from profiles where id = auth.uid()), false)
$$;

-- สิทธิ์ในสถาบัน: คืน member_role ของ user ปัจจุบันในสถาบันนั้น (null ถ้าไม่ใช่สมาชิก active)
create or replace function my_member_role(inst uuid) returns member_role
language sql stable security definer as $$
  select member_role from institution_members
  where institution_id = inst and user_id = auth.uid() and status = 'active'
$$;

create or replace function is_inst_admin(inst uuid) returns boolean
language sql stable security definer as $$
  select coalesce(my_member_role(inst) in ('owner','admin'), false)
$$;

create or replace function can_issue(inst uuid) returns boolean
language sql stable security definer as $$
  select coalesce(my_member_role(inst) in ('owner','admin','issuer'), false)
$$;

-- ===== RLS =====
alter table profiles enable row level security;
alter table institutions enable row level security;
alter table wallets enable row level security;
alter table certificates enable row level security;
alter table portfolio_items enable row level security;
alter table verification_requests enable row level security;
alter table audit_logs enable row level security;

-- profiles
create policy "own profile rw" on profiles for all using (id = auth.uid());
create policy "public read visible" on profiles for select using (visibility = 'public');
create policy "inst admin read members" on profiles for select
  using (exists (select 1 from institution_members m where m.user_id = profiles.id and is_inst_admin(m.institution_id)));
create policy "staff all" on profiles for all using (is_platform_staff());

-- institutions
create policy "public read approved" on institutions for select using (status='approved');
create policy "member read" on institutions for select using (my_member_role(id) is not null);
create policy "inst admin update" on institutions for update using (is_inst_admin(id));
create policy "staff all" on institutions for all using (is_platform_staff());
-- insert ทำผ่าน API route register-institution (สร้าง institution + owner membership + verification_request)

-- institution_members
create policy "self read" on institution_members for select using (user_id = auth.uid());
create policy "inst admin rw" on institution_members for all using (is_inst_admin(institution_id));
create policy "self request join" on institution_members for insert
  with check (user_id = auth.uid() and status = 'pending' and member_role = 'member');
create policy "staff all" on institution_members for all using (is_platform_staff());

-- invitations
create policy "inst admin rw" on invitations for all using (is_inst_admin(institution_id));
-- การใช้รหัสเชิญทำผ่าน API route accept-invitation (service role)

-- wallets: ไม่ให้ client อ่าน/เขียนเลย (ใช้ service role ใน API route เท่านั้น)
-- (ไม่สร้าง policy = ปิดหมด)

-- certificates
create policy "student read own" on certificates for select using (student_id = auth.uid());
create policy "issuer read own issued" on certificates for select using (issued_by = auth.uid());
create policy "inst admin read all" on certificates for select using (is_inst_admin(institution_id));
create policy "staff all" on certificates for all using (is_platform_staff());
-- insert/update ทำผ่าน API route (service role) เท่านั้น

-- portfolio_items
create policy "student own" on portfolio_items for all using (student_id = auth.uid());
create policy "public read" on portfolio_items for select using (is_public = true);

-- verification_requests
create policy "inst admin read" on verification_requests for select using (is_inst_admin(institution_id));
create policy "staff all" on verification_requests for all using (is_platform_staff());

-- notifications
alter table notifications enable row level security;
create policy "own read/update" on notifications for select using (user_id = auth.uid());
create policy "own mark read" on notifications for update using (user_id = auth.uid());
-- insert ผ่าน service role เท่านั้น

-- login_events: ปิดหมด (service role เท่านั้น), admin อ่านได้
alter table login_events enable row level security;
create policy "staff read" on login_events for select using (is_platform_staff());

-- audit_logs: admin read only
create policy "staff read" on audit_logs for select using (is_platform_staff());
create policy "inst admin read own" on audit_logs for select
  using (target_type = 'institution' and is_inst_admin(target_id::uuid));
```

Trigger: เมื่อ auth.users ถูกสร้าง → insert profiles จาก `raw_user_meta_data` (role, first_name, ...) และเรียก create-wallet
(สร้าง wallet ใน trigger ไม่ได้ ให้ frontend เรียก API route `create-wallet` หลัง signup สำเร็จ หรือใช้ Database Webhook)

Storage buckets: `avatars` (public), `logos` (public), `portfolio` (public read, owner write), `certificates` (public read, service write), `institution-docs` (private: inst admin เขียน, staff อ่าน), `templates` (public read, inst admin write)

### Migration `0002_extensions.sql` (ตารางจากหัวข้อ 12)

```sql
-- ===== เพิ่มคอลัมน์ =====
alter table profiles
  add column consent_at timestamptz,
  add column consent_version text,
  add column deleted_at timestamptz;            -- soft delete 30 วัน

alter type cert_status add value 'unclaimed';   -- ออกแล้วแต่ผู้รับยังไม่มีบัญชี
create type cert_category as enum ('activity','academic','training','skill','award','other');

alter table certificates
  add column template_id uuid,
  add column category cert_category default 'other',
  add column expires_at timestamptz,
  add column metadata jsonb default '{}',
  add column visibility boolean not null default true,   -- แสดงในพอร์ตสาธารณะ
  add column contract_address text,                      -- contract ที่ใช้ตอนออก
  add column idempotency_key uuid unique,
  add column claimed_at timestamptz;

-- ===== CERTIFICATE TEMPLATES =====
create table certificate_templates (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  name text not null,
  background_url text,               -- รูปพื้นหลัง A4 landscape (bucket templates)
  layout jsonb not null,             -- ตำแหน่ง/ฟอนต์/ขนาดของ field: recipient_name, activity, date, issuer_name, signature, qr
  signature_url text,
  signer_name text, signer_title text,
  is_default boolean default false,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);
alter table certificates add constraint fk_template foreign key (template_id) references certificate_templates(id);

-- ===== INSTITUTION DOCS (หลักฐานยืนยันสถาบัน) =====
create table institution_docs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  doc_type text not null,            -- license / authorization_letter / other
  file_url text not null,
  uploaded_by uuid references profiles(id),
  created_at timestamptz default now()
);
alter table verification_requests add column reject_reason text;

-- ===== BATCH ISSUE JOBS =====
create type job_status as enum ('queued','running','done','failed','partial');
create table issue_jobs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id),
  template_id uuid references certificate_templates(id),
  created_by uuid references profiles(id),
  total int not null default 0, done int not null default 0, failed int not null default 0,
  status job_status not null default 'queued',
  created_at timestamptz default now(), finished_at timestamptz
);
create table issue_job_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references issue_jobs(id) on delete cascade,
  row_no int, recipient_name text, recipient_email text,
  activity_name text, description text, expires_at timestamptz,
  certificate_id uuid references certificates(id),
  status job_status not null default 'queued',
  error text
);

-- ===== CHAIN TXS (ทุกธุรกรรมที่ส่งขึ้นเชน) =====
create type tx_status as enum ('pending','confirmed','failed');
create table chain_txs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                -- issue / revoke / approve_issuer / revoke_issuer
  ref_id uuid,                       -- certificate_id หรือ institution_id
  tx_hash text unique,
  nonce bigint,
  status tx_status not null default 'pending',
  gas_used bigint, error text, attempts int default 0,
  created_at timestamptz default now(), confirmed_at timestamptz
);
-- แถว lock สำหรับ nonce
create table system_wallet_state (
  id int primary key default 1 check (id = 1),
  address text not null,
  next_nonce bigint not null default 0,
  last_balance_wei numeric, balance_checked_at timestamptz
);

-- ===== RATE LIMITS (ถ้าไม่ใช้ Redis) =====
create table rate_limits (
  key text primary key,              -- 'verify:<ip>' / 'login:<email>'
  count int not null default 0,
  window_start timestamptz not null default now()
);

-- ===== SYSTEM CONFIG (super_admin แก้จาก /admin/system) =====
create table system_config (
  key text primary key, value jsonb not null, updated_by uuid, updated_at timestamptz default now()
);
insert into system_config(key,value) values
  ('contract_address','""'), ('contract_version','"1"'), ('wallet_min_eth','0.05'),
  ('verify_rate_limit_per_min','30'), ('portfolio_quota_mb','500');

-- ===== RLS =====
alter table certificate_templates enable row level security;
create policy "inst member read" on certificate_templates for select using (my_member_role(institution_id) is not null);
create policy "inst admin rw" on certificate_templates for all using (is_inst_admin(institution_id));

alter table institution_docs enable row level security;
create policy "inst admin rw" on institution_docs for all using (is_inst_admin(institution_id));
create policy "staff read" on institution_docs for select using (is_platform_staff());

alter table issue_jobs enable row level security;
alter table issue_job_items enable row level security;
create policy "issuer read own job" on issue_jobs for select using (created_by = auth.uid() or is_inst_admin(institution_id));
create policy "job items read" on issue_job_items for select
  using (exists (select 1 from issue_jobs j where j.id = job_id and (j.created_by = auth.uid() or is_inst_admin(j.institution_id))));

alter table chain_txs enable row level security;
create policy "staff read" on chain_txs for select using (is_platform_staff());
alter table system_wallet_state enable row level security;   -- service role only
alter table rate_limits enable row level security;           -- service role only
alter table system_config enable row level security;
create policy "staff read" on system_config for select using (is_platform_staff());
create policy "super write" on system_config for all using (current_role() = 'super_admin');

-- ===== pg_cron (เปิด extension pg_cron + pg_net ใน Dashboard) =====
-- ทุก 2 นาที: reconcile-txs | ทุกชั่วโมง: check-wallet-balance | ทุกวัน 03:00: cleanup (login_events > 90 วัน, soft-deleted > 30 วัน)
```

Trigger เพิ่มเติม: `prevent_role_change` บน profiles (ถ้า `auth.uid()` ไม่ใช่ staff ห้ามแก้ `role`), `on_email_confirmed` → เรียก claim-certificates

---

## 6. Smart Contract — `CertificateRegistry.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";

contract CertificateRegistry is Ownable {
    struct Certificate {
        bytes32 docHash;        // sha256 ของไฟล์
        // ipfsCid ไม่เก็บใน storage (D-033) — อยู่ใน event CertificateIssued + DB
        address issuer;
        bytes32 studentIdHash;  // keccak256(student uuid) ไม่เก็บข้อมูลส่วนตัวตรง ๆ
        uint64  issuedAt;
        bool    revoked;
        uint64  revokedAt;
        string  revokeReason;
    }

    mapping(address => bool)     public approvedIssuers;
    mapping(bytes32 => Certificate) private certs;      // certUid => cert
    mapping(bytes32 => bytes32)  public hashToCertUid;  // docHash => certUid (lookup ตอน verify ด้วยไฟล์)

    event IssuerApproved(address indexed issuer);
    event IssuerRevoked(address indexed issuer);
    event CertificateIssued(bytes32 indexed certUid, address indexed issuer, bytes32 docHash, string ipfsCid);
    event CertificateRevoked(bytes32 indexed certUid, string reason);

    constructor() Ownable(msg.sender) {}

    modifier onlyIssuer() { require(approvedIssuers[msg.sender], "not approved issuer"); _; }

    function approveIssuer(address issuer) external onlyOwner { approvedIssuers[issuer] = true; emit IssuerApproved(issuer); }
    function revokeIssuer(address issuer)  external onlyOwner { approvedIssuers[issuer] = false; emit IssuerRevoked(issuer); }

    // เพราะระบบเป็น custodial: owner (system wallet) เรียกแทน issuer ได้
    function issueCertificate(bytes32 certUid, bytes32 docHash, string calldata ipfsCid,
                              address issuer, bytes32 studentIdHash) external onlyOwner {
        require(approvedIssuers[issuer], "issuer not approved");
        require(certs[certUid].issuedAt == 0, "exists");
        require(hashToCertUid[docHash] == bytes32(0), "hash exists");
        certs[certUid] = Certificate(docHash, issuer, studentIdHash, uint64(block.timestamp), false, 0, "");
        hashToCertUid[docHash] = certUid;
        emit CertificateIssued(certUid, issuer, docHash, ipfsCid);
    }

    function revokeCertificate(bytes32 certUid, string calldata reason) external onlyOwner {
        Certificate storage c = certs[certUid];
        require(c.issuedAt != 0, "not found");
        require(!c.revoked, "already revoked");
        c.revoked = true; c.revokedAt = uint64(block.timestamp); c.revokeReason = reason;
        emit CertificateRevoked(certUid, reason);
    }

    // 0 = not found, 1 = verified, 2 = revoked
    function verify(bytes32 certUid) external view returns (uint8 status, Certificate memory c) {
        c = certs[certUid];
        if (c.issuedAt == 0) return (0, c);
        if (c.revoked || !approvedIssuers[c.issuer]) return (2, c);
        return (1, c);
    }

    function verifyByHash(bytes32 docHash) external view returns (uint8 status, Certificate memory c) {
        bytes32 uid = hashToCertUid[docHash];
        if (uid == bytes32(0)) { return (0, c); }
        return this.verify(uid);
    }
}
```

> **อัปเดต 2026-10-13 (D-019):** ของจริงไม่เก็บ `revokeReason` บนเชน และรับ owner ผ่าน constructor — ดู `contracts/contracts/CertificateRegistry.sol`

หมายเหตุ: ถ้าอาจารย์ต้องการให้ issuer เซ็นเองจริง ๆ (ไม่ผ่าน owner) → เปลี่ยน `issueCertificate/revokeCertificate` เป็น `onlyIssuer` และให้ API route ถอดรหัส private key ของสถาบันมาเซ็น `ASK USER` ตอนทำ Phase 2

Hardhat: ติดตั้ง `@openzeppelin/contracts`, `@nomicfoundation/hardhat-toolbox`; network sepolia ใช้ `SEPOLIA_RPC_URL` + `DEPLOYER_PRIVATE_KEY`; เขียน test ครอบคลุม issue / duplicate hash / revoke / verify ทั้ง 3 สถานะ / non-approved issuer

---

## 7. API Routes (`apps/api`, Node.js + TypeScript)

ทุกฟังก์ชันตรวจ JWT ด้วย `supabaseClient.auth.getUser()` ยกเว้น `verify-certificate`
ใช้ `SUPABASE_SERVICE_ROLE_KEY` เขียนตารางที่ RLS ปิดไว้

### `src/lib/`
- `chain.ts` — `getContract()` คืน ethers Contract ที่ต่อกับ `SEPOLIA_RPC_URL` และ signer จาก `SYSTEM_WALLET_PRIVATE_KEY`
- `pinata.ts` — `pinFile(bytes, filename)` → คืน `{ cid }` (POST `https://api.pinata.cloud/pinning/pinFileToIPFS`, header `Authorization: Bearer PINATA_JWT`)
- `crypto.ts` — `sha256Hex(bytes)`, `encryptPK(pk)`, `decryptPK(enc)` (AES-256-GCM ด้วย `WALLET_ENC_KEY`)

### `issue-certificate` (POST, ต้อง `can_issue(institution_id)` = true, สถาบันต้อง approved)
Input (multipart): `institution_id`, `mode: 'template'|'upload'`, `template_id?` หรือ `file?`, `recipient_name`, `activity_name`, `description?`, `student_email`, `category?`, `expires_at?`, `idempotency_key`
Flow:
1. auth → รับ `institution_id` จาก body, ตรวจ `can_issue()` (owner/admin/issuer), ต้อง `status='approved'` และมี `wallet_address`; บันทึก `issued_by = auth.uid()`
2. ถ้ามี `idempotency_key` ซ้ำ → คืนผลเดิม; insert `certificates` ก่อน (status pending) เพื่อได้ `id`; mode template → `render-certificate` ได้ PDF bytes, mode upload → ใช้ไฟล์ที่ส่งมา → `docHash = sha256Hex(bytes)`; เช็กว่ายังไม่มี cert ที่ hash นี้
3. หา `student_id` จาก `student_email` (ถ้าไม่พบ เก็บ email ไว้ match ทีหลัง)
4. (insert แล้วในข้อ 2) อัปเดต doc_hash, template_id, category, expires_at, contract_address
5. อัปไฟล์ขึ้น Supabase Storage bucket `certificates` (cache) → `file_url`
6. `cid = pinFile(...)`
7. `certUid = keccak256(certificates.id)`; `studentIdHash = keccak256(student_id ?? student_email)`
8. lock `system_wallet_state` → จอง nonce → insert `chain_txs` pending → `tx = contract.issueCertificate(certUid, '0x'+docHash, cid, institution.wallet_address, studentIdHash, { nonce })`; `await tx.wait()` → `chain_txs` confirmed + gas_used
9. update row: `status = student_id ? 'verified' : 'unclaimed'`, ipfs_cid, tx_hash_issue, issued_at, cert_uid; ถ้า error → `status='failed'` + `chain_txs` failed (reconcile/retry ภายหลัง)
10. notify ผู้รับ (in-app ถ้ามีบัญชี; email เสมอ พร้อมลิงก์ /verify/<id>)
11. insert `audit_logs`; return `{ id, cert_uid, tx_hash, cid, status }`

### `revoke-certificate` (POST)
Input: `{ certificate_ids: string[], reason: string }` — รองรับหลายรายการ
สำหรับแต่ละรายการ: ตรวจสิทธิ์ — `is_inst_admin(institution_id)` เพิกถอนได้ทุกใบ, `issuer` เพิกถอนได้เฉพาะ `issued_by = auth.uid()` → `contract.revokeCertificate(certUid, reason)` → update `status='revoked', revoke_reason, revoked_at, tx_hash_revoke` → audit

### `verify-certificate` (GET/POST, public, ไม่ต้อง auth)
Input: `?cert_uid=` หรือ `?id=` (uuid) หรือ multipart `file` (คำนวณ hash แล้วเรียก `verifyByHash`)
Output: `{ status: 'verified'|'unverified'|'revoked'|'expired', chain: {...}, certificate: {activity_name, recipient_name (ถ้าเจ้าของอนุญาต), institution:{name,logo_url}, issued_by_name, issued_at, expires_at, original_ticket} }` (ไม่ส่ง CID, tx hash และ contract: D-081, D-098)
ตรวจ rate limit (`rate_limits` key `verify:<ip>`) และ Turnstile token เมื่อเรียกจากหน้าเว็บ; `expired` = chain บอก verified แต่ `expires_at < now()`
**ต้องอ่านจาก chain เสมอ** ไม่ใช่จาก DB อย่างเดียว (จุดขายของโปรเจกต์)

### `approve-institution` (POST, role=platform_admin/super_admin)
Input: `{ institution_ids: string[], approve: boolean }`
สำหรับแต่ละสถาบัน: ถ้ายังไม่มี wallet → สร้าง (เรียก logic ของ create-wallet) → `contract.approveIssuer(address)` (หรือ `revokeIssuer` ถ้า suspend) → update `institutions.status`, `verification_requests` → audit

### `register-institution` (POST, auth ใด ๆ)
Input: `{ name, address, contact_email, website? }` → สร้าง `institutions` (status pending) + `institution_members` (owner, active) + `verification_requests` + เปลี่ยน `profiles.role` ของผู้สมัครเป็น `institution_admin` (ถ้ายังเป็น learner/educator) + notify platform_admin ทุกคน

### `create-invitation` (POST, ต้อง `is_inst_admin`)
Input: `{ institution_id, member_role, email?, max_uses?, expires_in_hours? }` → สร้างรหัส 8 ตัว (A–Z0–9) → คืน `{ code, link: APP_URL/join/<code> }`; ถ้าระบุ email → ส่งอีเมลเชิญ

### `accept-invitation` (POST, auth ใด ๆ)
Input: `{ code }` → ตรวจ expires/max_uses/email → upsert `institution_members` status `active` ด้วย member_role ของคำเชิญ → `used_count++` → notify inst admin

### `manage-member` (POST, ต้อง `is_inst_admin`)
Input: `{ institution_id, user_id, action: 'approve'|'set_role'|'remove', member_role? }` → อัปเดต `institution_members`; ห้ามลด owner เอง; การโอน owner ต้อง reauth → audit + notify

### `manage-platform-admin` (POST, role=super_admin เท่านั้น, ต้อง reauth)
Input: `{ action: 'create'|'remove', email }` → สร้าง auth user + profile role `platform_admin` (ส่งอีเมลตั้งรหัสผ่าน) หรือลดเป็น learner → audit

### `create-wallet` (POST, auth ใด ๆ, idempotent)
`ethers.Wallet.createRandom()` → encrypt pk → insert `wallets` → คืน `address` เท่านั้น

### `render-certificate` (internal, เรียกจาก issue-certificate / issue-batch)
Input: `{ template_id, fields: { recipient_name, activity_name, date, ... }, cert_id }` → pdf-lib วาดตาม `layout` + ฝัง QR (`APP_URL/verify/<cert_id>`, lib `qrcode`) + ฟอนต์ไทย (Sarabun/Noto Sans Thai ฝังใน function) → คืน PDF bytes; **ต้อง deterministic** (ไม่ใส่ timestamp สร้างไฟล์ใน metadata) เพื่อให้ hash คงที่

### `issue-batch` (POST, ต้อง `can_issue`)
Input: `{ institution_id, template_id, items: [...] }` (มาจาก CSV ที่ validate แล้ว) → สร้าง `issue_jobs` + items → ตอบ job_id ทันที → ประมวลผลต่อด้วย `EdgeRuntime.waitUntil()` ทีละรายการ (render → hash → IPFS → tx) อัปเดต done/failed; ถ้า function ถูกหยุดกลางทาง cron `reconcile-txs` จะหยิบ job `running` ที่ค้างมาทำต่อ

### `reconcile-txs` (cron, service role)
ตรวจ `chain_txs` pending → `provider.getTransactionReceipt` → confirmed/failed + gas_used → อัปเดต certificates/institutions; ทำต่อ issue_jobs ที่ค้าง; retry failed ≤ 3 ครั้ง

### `check-wallet-balance` (cron)
อ่าน balance system wallet → บันทึก `system_wallet_state` → ต่ำกว่า `wallet_min_eth` → notify super_admin + email

### `claim-certificates` (trigger เมื่ออีเมลยืนยัน / เรียกซ้ำได้)
> ทำจริง (D-034): ไม่มี route — trigger `on_auth_user_created_claim` บน `auth.users` (migration 0009) และจับคู่ผู้รับตอนออกใบเฉพาะบัญชีที่ยืนยันอีเมลแล้ว (`confirmed_profile_id`)

หา `certificates` ที่ `student_id is null and student_email = <email ที่ยืนยันแล้ว>` → set `student_id, claimed_at, status verified` → notify

### `update-recipient` (POST, ต้อง `is_inst_admin` หรือ issuer เจ้าของใบ)
แก้ `student_email` ได้เฉพาะใบ `unclaimed` → audit → ส่งอีเมลแจ้งผู้รับใหม่

### `delete-account` (POST, auth เจ้าของ, ต้อง reauth)
soft delete: `profiles.deleted_at`, ปิด login (ban ผ่าน `auth.admin.updateUserById`), unpin ไฟล์พอร์ต; cron ลบถาวรหลัง 30 วัน (ใบรับรองที่ได้รับจะเหลือแต่ hash บนเชน ไฟล์ IPFS ของใบยังอยู่เพราะเป็นของสถาบัน)
- ทำจริง: route เดียว `account-settings` (POST, ทุก role, ต้อง reauth) มี 2 action — `two_factor { enabled }` (ปิดไม่ได้ถ้าบัญชีถูกบังคับ → 409 `two_factor_forced`; migration 0025 ถอนสิทธิ์ client เขียน `two_factor_enabled`) และ `delete { confirm_email }` ใช้ `softDeleteUser()` ตัวเดียวกับ `manage-user` (ban + `deleted_at` + `is_active=false` + audit `user.delete_self`); ปฏิเสธ `confirm_email_mismatch` (400), `last_super_admin` (409), `institution_has_members` (409) — ยังไม่มี unpin/cron ลบถาวร

### `export-data` (POST, auth เจ้าของ)
รวม profile + portfolio_items + certificates เป็น JSON + zip ไฟล์ → อัป bucket ชั่วคราว (signed URL หมดอายุ 24 ชม.) → ส่งอีเมล
- ทำจริง: ไม่มี API route — หน้า `/me/settings` อ่านข้อมูลของตัวเองผ่าน RLS (profile, portfolio_items, certificates, institution_members, notifications แบบเลือกคอลัมน์) แล้วดาวน์โหลดเป็นไฟล์ JSON ในเบราว์เซอร์ (`services/account.ts` `exportMyData`) ไม่รวมตัวไฟล์

### `admin-delete-user` / `suspend-user` (POST, staff, ต้อง reauth)
ระงับ = ban + `is_active=false`; ลบ = soft delete แบบเดียวกับ delete-account → audit + email แจ้งผู้ใช้

### `cleanup` (cron รายวัน)
ลบ `login_events` > 90 วัน, hard-delete บัญชี soft-deleted > 30 วัน, ลบ export ชั่วคราวที่หมดอายุ

---

## 8. Frontend — Routes และหน้าจอ (ตาม UI ในโครงร่าง)

> ทิศทางภาพ, design tokens, typography ไทย, component กลาง, หลัก UX และ accessibility อยู่ในไฟล์แยก **`DESIGN_SYSTEM.md`** — อ่านก่อนสร้างหน้าใหม่ทุกครั้ง

### Public
- `/` หน้าหลัก (D-085 ชุดที่ 2): ช่องวางไฟล์ตรวจสอบเกียรติบัตรอยู่บนสุด ผลแทนทั้งหน้า ตามด้วยผล 4 แบบ, ทำงานอย่างไร, แฟ้มสะสมผลงานแนะนำ (สูงสุด 8) และสถาบันที่เข้าร่วม (สูงสุด 6)
- `/search?q=&tab=` ช่องค้นหา แท็บบุคคลและสถาบัน (query `profiles` visibility=public + `institutions` approved)
- `/p/:slug` โปรไฟล์ที่แชร์ (มุมมองบุคคลภายนอก) + แกลเลอรีผลงาน + เกียรติบัตร verified
- `/org/:id` หน้ารายละเอียดสถาบัน + สถานะบัญชี (D-031: `/institution/:instId` เป็นโซนสมาชิก)
- `/verify` ตรวจสอบเกียรติบัตร: เลือกหรือวางไฟล์แล้วตรวจทันที หรือกรอกรหัส/ลิงก์ ใช้ `VerifyTool` ตัวเดียวกับหน้าแรก; แสดงผล ข้อมูลบนใบ และภาพตัวอย่างที่เบลอรหัส (D-080, D-081) ไม่มี tx hash, CID หรือปุ่มดาวน์โหลด
  - หลายไฟล์: เรียงใบที่ต้องระวังขึ้นก่อน เปิดแถวที่ไม่ตรงกับต้นฉบับและถูกเพิกถอนไว้ ถ้าไม่มีแถวแบบนั้นเปิดแถวแรก
  - เลือกหลายไฟล์แต่ตรวจได้ไฟล์เดียว: บอกชื่อไฟล์ที่ตรวจ และจำนวนไฟล์ที่ไม่ได้ตรวจสอบ
  - ทำจริง (D-035): รับ PDF / JPG / PNG / WebP / ZIP ≤ 10 ไฟล์ ประมวลผลในเบราว์เซอร์; ไฟล์ที่ hash ไม่ตรงแต่มี QR/รหัส → เทียบกับต้นฉบับจาก IPFS แล้วแสดงระดับ (เนื้อหาตรงกับต้นฉบับ / ใกล้เคียงต้นฉบับ NN% / ไม่ตรงกับต้นฉบับ / เทียบกับต้นฉบับไม่ได้) พร้อมภาพคู่และกรอบจุดที่ต่าง (ภาพที่ไม่เบลอคือไฟล์ที่ผู้ตรวจนำมาเอง ต้นฉบับแสดงเฉพาะภาพตัวอย่างที่เบลอ) — ไม่มีตรา ✅
- `/verify/:certId` ลิงก์ตรวจสอบเฉพาะใบ (ใช้ตอนแชร์/QR)
- `/s/:token` ลิงก์แชร์ของเจ้าของ (D-041, D-081): ไฟล์ต้นฉบับและรหัสทางเทคนิค; สถานะบนการ์ดมาจากฐานข้อมูล จึงใช้คำว่า "บันทึกลงบล็อกเชนแล้ว" ผลจริงอยู่ที่ `/verify/:id`
- `/login`, `/login?as=institution` และ `/admin/login`: ฟอร์มในหน้าของตัวเองพร้อมแถบบทบาท 3 ลิงก์ (ไม่มีหน้าเลือกบทบาทแล้ว รูปที่ 11 ในเล่มต้องเปลี่ยน)
- `/register` **wizard 5 ขั้นตาม 8.2** — เลือก "นักเรียน/นักศึกษา" (ชื่อ, นามสกุล, อีเมล, รหัสผ่าน, ระดับการศึกษา, สถานศึกษา optional) หรือ "ครู/อาจารย์" (เพิ่มตำแหน่ง) → `/verify-email`

### บุคคล — learner / educator (`/me/*`, layout มี sidebar ซ้าย)
- `dashboard` — ไม่มีหน้าสรุปแล้ว พาไปหน้าหลัก `/` (D-062); จำนวนเอกสารแยกสถานะอยู่ที่ตัวกรองของ `documents` และสถาบันที่สังกัดอยู่ที่ `institutions`
> **D-085 ชุดที่ 3:** เมนูเหลือ แฟ้มสะสมผลงาน, ข้อมูลส่วนตัว, สถาบันของฉัน (และหน้าหลัก, ตั้งค่า) ไม่ตรงกับเมนูในเล่มบทที่ 2 แล้ว
- `profile` — ฟอร์มหน้าเดียว 4 ส่วน: รูปและชื่อ, ข้อมูลติดต่อ, การศึกษาและทักษะ (learner มี education_level, educator และเจ้าหน้าที่มี position), ใครเห็นแฟ้มได้ (`#privacy`: public/link_only/private และข้อมูลที่ผู้อื่นเห็น); ปุ่มบันทึกเดียว ส่งเฉพาะช่องที่เปลี่ยน
- `upload` — ไม่ใช่หน้าแล้ว พาไป `documents?add=1`
- `documents` — แฟ้มเดียวของ portfolio_items + certificates ที่ได้รับ เป็นการ์ดภาพจริง กรองตามสถานะ ค้นหาและเรียงเมื่อเกิน 8 รายการ (ตัวกรอง คำค้น และการเรียงอยู่ในที่อยู่หน้าเว็บ: `status`, `q`, `sort`); ช่อง "เพิ่มไฟล์" (ลากวาง, เลือกไฟล์, ถ่ายรูป) อัปโหลดทีละไฟล์ลง `portfolio_items`; แผงเอกสาร (`?doc=cert-<id>` หรือ `?doc=item-<id>`) มีปุ่มแชร์ และดาวน์โหลดหรือเปิดดูตามชนิดเอกสาร; ส่วนที่พับไว้: เกียรติบัตรมีลำดับเหตุการณ์ กับ Token ID และ CID, ผลงานที่อัปโหลดเองมีขนาดไฟล์ และเมื่อมีบันทึกบนบล็อกเชนมี hash, CID, Token ID, สถานะ และลิงก์ธุรกรรม (ไม่มีลำดับเหตุการณ์); เลือกแชร์ได้ครั้งละไม่เกิน 20 รายการ; "แชร์แฟ้ม" ให้ลิงก์ `/p/<slug>`
- `institutions` — การ์ดเดียวรวมสถาบันที่สังกัดกับคำขอที่รอยืนยัน (ยกเลิกคำขอได้) และค้นหาสถาบันเพื่อกด "ส่งคำขอเข้าร่วม" (เจ้าหน้าที่ระบบไม่มีส่วนค้นหา); ลิงก์ "ลงทะเบียนสถาบัน" (ไป `/institution/register`) ไม่แสดงกับเจ้าของสถาบันที่ยังไม่ถูกยกเลิกสถานะ; เข้าร่วมด้วยรหัสใช้ลิงก์คำเชิญ `/join/:code` ไม่มีปุ่มในหน้านี้
- `/join/:code` — หน้ารับคำเชิญ (ถ้ายังไม่ login → login ก่อนแล้วกลับมา)
- `settings` — 2FA, รับอีเมล, logout ทุกอุปกรณ์, ส่งออกข้อมูล, ลบบัญชี (reauth + confirm)
- `/privacy`, `/terms` (public)

### สถาบัน (`/institution/:instId/*`) — เข้าได้เมื่อเป็นสมาชิก active; เมนูแสดงตาม member_role
> **D-085:** เมนูเหลือ 5 รายการ (ภาพรวม, เกียรติบัตร, สมาชิก, ประวัติ, ข้อมูลสถาบัน) ไม่ตรงกับเมนูในเล่มบทที่ 2 แล้ว โครงหน้าอยู่ใน `DESIGN_SYSTEM.md` §4; "หน้าหลัก" คือโลโก้
- `dashboard` (ภาพรวม, สมาชิกทุกคน) — จำนวนใบที่มีผล/ถูกเพิกถอน/กำลังบันทึก/บันทึกไม่สำเร็จ (ลิงก์ไป `certificates?status=failed`), การ์ดนักเรียน; แถบแจ้งถ้าสถาบันยังไม่ได้รับอนุมัติ
- `certificates` (เกียรติบัตร; owner/admin/issuer) — รวมเป็นกลุ่มตาม `activity_name`; issuer เห็นเฉพาะใบที่ตัวเองออก; ค้นหากิจกรรม/ผู้รับ และกรองสถานะ; สถานะหน้าอยู่ใน URL (`activity`, `q`, `status`)
  - ในกิจกรรม: ตารางเรียงได้ หน้าละ 20 แถว, กดชื่อผู้รับเปิดแผงด้านข้าง (ภาพ, สถานะ, รหัสเกียรติบัตร, ลำดับเหตุการณ์, แชร์, เปิดไฟล์, ลองอีกครั้ง)
  - เพิกถอน: ติ๊กไม่เกิน 10 ใบ → กล่องเลือกเหตุผลและตรวจรายชื่อ → ยืนยันตัวตน → เพิกถอนทีละใบ
- `certificates/issue` (owner/admin/issuer) — **ออกเกียรติบัตร 3 ขั้น** ใช้ทั้ง 1 คนและหลายคน (ไม่เกิน 50): ① กิจกรรมและแบบ (แม่แบบสำเร็จรูป / แบบของสถาบัน / อัปโหลดไฟล์ที่ทำเสร็จแล้ว ซึ่งออกได้ 1 คน) → ② ผู้รับ (สมาชิก, พิมพ์เอง, CSV) → ③ ตรวจทานและออก แล้วยืนยันตัวตนและแสดงความคืบหน้าทีละใบ (ดู §12.2); `?activity=` กรอกชื่อกิจกรรมให้
- `members` (owner/admin) — แท็บสมาชิก: ตารางสมาชิก, เปลี่ยน role, ถอดออก, รหัสเชิญ, โอน owner (reauth); แท็บ `?tab=requests` คำขอเข้าร่วมสถาบัน
- `audit` (ประวัติ; owner/admin) — ประวัติการทำรายการในสถาบัน
- `info` (owner/admin) — แท็บข้อมูลสถาบัน: ชื่อ, อีเมลติดต่อ, ที่อยู่, เว็บไซต์, โลโก้, เอกสารหลักฐาน, สถานะ; แท็บ `?tab=templates` แม่แบบสำเร็จรูป 4 แบบ (D-050) ดูตัวอย่าง PDF จากเซิร์ฟเวอร์ และตั้งค่าเริ่มต้นแม่แบบกับผู้ลงนาม (`institutions.default_*`, migration 0024, เขียนผ่าน `institution-settings`) — *แผนเดิม (อัปพื้นหลัง, ลากวาง field บน canvas, เลือกฟอนต์) ไม่อยู่ในขอบเขตเวอร์ชันนี้*

**ลิงก์เดิมก่อน D-085** พาไปหน้าใหม่ (`app/OldPath.tsx`) เพราะการแจ้งเตือนและอีเมลที่ส่งไปแล้วใช้ path เดิม และ API ยังสร้างลิงก์ `/requests` อยู่ หน้าปลายทางตรวจสิทธิ์ตามปกติ

| เดิม | ใหม่ |
|---|---|
| `issued` | `certificates` (คง `q`) |
| `revoke` | `certificates` (คง `q`) |
| `issue` | `certificates/issue` |
| `jobs` | `certificates/issue` |
| `requests` | `members?tab=requests` (คง `q`) |
| `templates` | `info?tab=templates` |

- `/institution/register` — **wizard 4 ขั้นตาม 8.2** (ข้อมูล → หลักฐาน → ตรวจทาน → ส่งคำขอ) → เรียก `register-institution`

### เจ้าหน้าที่ระบบ (`/admin/*`) — platform_admin และ super_admin
- เมนู (D-085 ชุดที่ 4): งานประจำอยู่บน (คำขอยืนยันสถานะมีจำนวนที่รอ), กลุ่ม "เฉพาะผู้ดูแลระบบสูงสุด", กลุ่ม "บัญชีของฉัน"
- `dashboard` — แถบ "รอตรวจ N รายการ" แยกเอกสาร/สถาบัน/สมาชิก, สมาชิก, กำลังออนไลน์ (`last_seen_at` ภายใน 5 นาที), สถาบันที่ผ่านการยืนยัน, ใบที่ออกทั้งหมด, กราฟแท่งรายเดือน 12 เดือน, ผู้ใช้แยกตามบทบาท (แทนกราฟวงกลมตามรูปที่ 36 ในโครงร่าง)
- `requests` — เอกสาร สถาบัน และสมาชิกที่รอ เรียงรอนานที่สุดก่อน: รายการซ้าย รายละเอียดขวา ตอบแล้วไปรายการถัดไป; เลือกหลายรายการแล้วตอบพร้อมกัน (ทำทีละรายการ: สมาชิก, สถาบัน, เอกสาร); เอกสารที่ผ่านแต่บันทึกลงบล็อกเชนไม่สำเร็จอยู่ในแถบเหนือรายการพร้อม "ลองอีกครั้ง"
- `institutions` — ตาราง (ค้นหา, สถานะ, หน้าละ 25) → แผงรายละเอียด `?id=` (จำนวนสมาชิกและใบที่ออก) → ยืนยันสถานะ/ยกเลิกสถานะ (ถามในแผง + reauth)
- `users` — ตารางผู้ใช้ทุก role แบ่งหน้าจากฐานข้อมูลหน้าละ 25 (ค้นหา, บทบาท, สถานะ) → แผงรายละเอียด `?id=` → ยืนยันสถานะ/ระงับ/ลบบัญชี (ถามในแผง + reauth)
- `files` — คลังไฟล์: ค้นหา, ชนิดไฟล์, แหล่งเก็บ; ถังขยะที่ `?view=trash`
- `logs` — **ศูนย์ Log และรายงาน** ตามหัวข้อ 12.14: ช่องเลือกหมวดแบ่ง 4 กลุ่ม + filter + export CSV (แทนหน้า audit เดิม)
- **super_admin เท่านั้น:** `admins` (รายชื่อ, เพิ่ม/ถอด platform_admin — ถามก่อนถอดเสมอ), `system` (ค่าแก๊ส, สถานะ chain/IPFS, ปุ่ม "ตรวจอีกครั้ง", เติมค่าแก๊ส `#gas`, รายละเอียดทางเทคนิค)

### Auth / Guard
- `useAuth()` อ่าน session + role จาก `profiles` + รายการ `institution_members` ของตัวเอง (institution_id, member_role)
- `<RequireRole roles={[...]}>` สำหรับ platform role; `<RequireMemberRole instId roles={[...]}>` สำหรับหน้าในสถาบัน; redirect ไป `/403` ถ้าไม่ตรง
- หน้า login มีแถบบทบาท: ผู้ใช้ทั่วไป (`/login`), สถาบัน (`/login?as=institution`), เจ้าหน้าที่ (`/admin/login`, บังคับ 2FA); การสลับส่ง `from` ต่อ
- หน้า register: เลือก "นักเรียน/นักศึกษา" หรือ "ครู/อาจารย์" (กำหนด learner/educator); บัญชีสถาบันสมัครจากภายในแอปหลัง login (`/institution/register`)
- super_admin สร้างผ่าน seed script เท่านั้น; platform_admin สร้างโดย super_admin ผ่านหน้า `/admin/admins`

---


### 8.1 มาตรฐานการแจ้งผล (Feedback Standard) — บังคับทุกหน้า

**กติกาหลัก: ทุก action สำคัญต้องมีการแจ้งผลเสมอ ทั้งสำเร็จและล้มเหลว — ห้ามเงียบ** และข้อความล้มเหลวต้องเป็นภาษาคนธรรมดา ไม่ใช่ศัพท์เทคนิค/error ดิบ

**ระดับการแจ้ง (เลือกตามความรุนแรง):**
| ระดับ | ใช้เมื่อ | รูปแบบ |
|---|---|---|
| Toast (มุมจอ, หายเอง 4 วิ) | สำเร็จทั่วไป: บันทึกโปรไฟล์, คัดลอกลิงก์, mark read | ✅ เขียว + ข้อความสั้น |
| Toast ค้าง (ต้องกดปิด) | ล้มเหลวทั่วไปที่ลองใหม่ได้: เน็ตหลุด, โหลดไม่สำเร็จ | ❌ แดง + สาเหตุ + ปุ่ม "ลองอีกครั้ง" |
| **Modal/Dialog** | ผลของ action สำคัญที่แก้กลับยาก: เพิกถอน, บันทึกลงบล็อกเชนอีกครั้ง, อนุมัติ/ปฏิเสธ/ระงับ | ไอคอนใหญ่ ✅/❌ + หัวข้อ + สาเหตุ + สิ่งที่ควรทำต่อ + ปุ่ม action |
| Progress modal | งานหลายขั้น: ออกใบ (render→IPFS→blockchain), batch | stepper แสดงขั้นปัจจุบัน; fail ระบุว่าพังขั้นไหน |

**action ที่แจ้งผลเป็น Modal (`ResultDialog`) เสมอ:** เพิกถอน, บันทึกลงบล็อกเชนอีกครั้ง, และงานของเจ้าหน้าที่ระบบ: อนุมัติ/ปฏิเสธ/ระงับ และผลการตรวจเอกสาร

**action ที่แจ้งผลแบบอื่น (ไม่เปิด Modal ซ้อน):** อัปโหลดเข้าแฟ้ม — ความคืบหน้าและสาเหตุของแต่ละไฟล์แสดงในแผงเพิ่มไฟล์; ครบทุกไฟล์แล้วแผงปิดเองและมี toast; สำเร็จบางส่วนหรือไม่สำเร็จเลย บอกในแผง (หรือเป็น toast ถ้าออกจากแผงไปแล้ว) • ออกใบ (เดี่ยว/batch) — ผลรายใบในหน้าออกเกียรติบัตร พร้อม toast สรุป • อื่น ๆ ใช้ toast: บันทึกข้อมูลส่วนตัวและใครเห็นแฟ้มได้, ยกเลิกลิงก์แชร์, ขอเข้าร่วม/ยกเลิกคำขอ, เปิด-ปิด 2FA, ลบบัญชี • toast ที่ขึ้นระหว่างเปิดกล่องอยู่ในกล่องนั้น จึงกดปิดได้ทันที

**สถาปัตยกรรมข้อความ:**
- API routes ตอบ **machine code** เสมอ (`{ error: 'scan_failed', reason: 'pdf_active_content' }`) — ห้ามส่งข้อความ error ดิบของไลบรารีไปหน้าบ้าน
- Frontend มี **แคตตาล็อกกลางไฟล์เดียว** `src/lib/messages.ts` แปลง code → ภาษาไทยที่คนทั่วไปอ่านเข้าใจ + คำแนะนำว่าทำอะไรต่อ (ดูตัวอย่าง 15.14) — เพิ่ม error ใหม่ที่ไหนต้องเพิ่มข้อความที่นี่ (มี type บังคับ ให้ลืมไม่ได้)
- code ที่ไม่รู้จัก → ข้อความกลาง "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ (รหัส: <code>)" — แสดง code ไว้ท้ายเพื่อให้แจ้งปัญหาได้ แต่ไม่โชว์ stack trace เด็ดขาด
- ห้ามใช้คำ: hash, CID, nonce, RLS, JWT, token, 422 ฯลฯ ในข้อความหลัก (ใส่ได้ในส่วน "รายละเอียดเชิงเทคนิค" ที่พับไว้สำหรับผู้ใช้ระดับสถาบัน/แอดมินเท่านั้น)
- ทุกข้อความ fail ตอบ 3 คำถาม: **เกิดอะไรขึ้น / เพราะอะไร / ต้องทำอะไรต่อ**


### 8.2 มาตรฐาน Wizard (ขั้นตอนทีละสเต็ป) — ใช้กับ flow ที่ซับซ้อน

flow ที่มีหลายเรื่องให้กรอก/ตัดสินใจ ต้องทำเป็น **wizard**: แสดงทีละขั้น มีแถบความคืบหน้า (ชื่อขั้น + ตัวเลข x/y) ปุ่มย้อนกลับ/ถัดไป validate จบเป็นขั้น ๆ ห้ามข้ามขั้น มีขั้น "ตรวจทาน" สรุปทุกอย่างก่อนยืนยันเสมอ และจบด้วยหน้าผลลัพธ์ตามมาตรฐาน 8.1

**เมนูที่บังคับใช้ wizard:**
> **ทำจริง (D-085):** แถว "ออกเกียรติบัตร (เดี่ยว)" และ "ออกแบบ batch (CSV)" ด้านล่างเป็นแผนเดิม ปัจจุบันรวมเป็นขั้นตอนเดียว 3 ขั้นตาม §8 (`certificates/issue`)

| Flow | ขั้นตอน |
|---|---|
| **สมัครใช้งาน `/register`** | ① เลือกบทบาท (นักเรียน/นักศึกษา หรือ ครู/อาจารย์ — การ์ดใหญ่ 2 ใบ มีคำอธิบายใต้ภาพ) → ② ข้อมูลส่วนตัว (ชื่อ, ระดับการศึกษา/ตำแหน่ง, สถานศึกษา) → ③ บัญชี (อีเมล, รหัสผ่าน + แถบวัดความแข็งแรง, ยอมรับเงื่อนไข/PDPA) → ④ ยืนยันอีเมล (กรอก OTP 6 หลัก) → ⑤ เสร็จสิ้น (ยินดีต้อนรับ + ปุ่มลัด: เติมโปรไฟล์ / อัปผลงานแรก / เข้าร่วมสถาบัน) |
| **สมัครบัญชีสถาบัน `/institution/register`** | ① ข้อมูลสถาบัน → ② อัปโหลดหลักฐาน (บอกชัดว่ารับเอกสารอะไรบ้าง + ตัวอย่าง) → ③ ตรวจทาน → ④ ส่งคำขอ (ผลลัพธ์: อธิบายว่ารออนุมัติกี่วัน จะแจ้งทางไหน) |
| **ออกเกียรติบัตร (เดี่ยว)** | ① เลือกวิธี (ใช้เทมเพลต / อัปโหลดไฟล์) → ② ข้อมูลใบ (กิจกรรม, หมวด, วันหมดอายุ) → ③ ผู้รับ (ค้นหาสมาชิก/พิมพ์อีเมล) → ④ พรีวิวใบจริง → ⑤ ยืนยันตัวตน (OTP) → ⑥ Progress (render→IPFS→blockchain) → ผลลัพธ์ |
| **ออกแบบ batch (CSV)** | ① ดาวน์โหลดไฟล์ตัวอย่าง + อัปโหลด CSV → ② ตรวจสอบข้อมูล (ตารางไฮไลต์แถว error, แก้ inline ได้) → ③ เลือกเทมเพลต + พรีวิวใบแรก → ④ ตรวจทานจำนวน/สรุป → ⑤ ยืนยันตัวตน → ⑥ Progress realtime → สรุปผล (สำเร็จ/ล้มเหลว + retry) |
| **สร้างเทมเพลตใบรับรอง** | ① อัปพื้นหลัง (แนะนำขนาด) → ② วางองค์ประกอบบน canvas (ชื่อผู้รับ, กิจกรรม, วันที่) → ③ ลายเซ็น/ผู้ลงนาม + ตำแหน่ง QR → ④ พรีวิว PDF จริง → ⑤ บันทึก/ตั้งเป็นค่าเริ่มต้น |
| **ลบบัญชี** | ① อธิบายผลกระทบ (อะไรหาย อะไรอยู่ เช่น hash บนเชนลบไม่ได้) → ② ยืนยันตัวตน (OTP) → ③ พิมพ์คำยืนยัน + ปุ่มลบ (ผลลัพธ์: บอกช่วง 30 วันที่กู้คืนได้) |
| **เปิดใช้ 2FA ครั้งแรก** | ① อธิบายว่าคืออะไร ทำไมควรเปิด → ② ทดสอบรับ OTP 1 ครั้ง → ③ เสร็จสิ้น |

**เมนูที่ไม่ใช้ wizard (ตั้งใจ):** login (ต้องเร็ว), แก้โปรไฟล์/ข้อมูลสถาบัน (ฟอร์มเดียวจบ), อัปผลงาน (drag&drop ตรง ๆ), เพิกถอน (modal ยืนยัน 2 ชั้นพอ — ทำเป็น wizard จะช้าเกินสำหรับงานที่ผู้ใช้รู้อยู่แล้วว่าจะทำอะไร)

**กติกา wizard ทุกตัว:**
- ร่างค้างไว้ได้: เก็บ state ลง sessionStorage (register) หรือ DB draft (issue/template) — ปิดหน้าแล้วกลับมาต่อได้, มี toast "บันทึกร่างแล้ว"
- ปุ่ม "ย้อนกลับ" ไม่ทำข้อมูลหาย; ขั้นที่ผ่าน validate แล้วคลิกที่แถบ progress เพื่อกระโดดกลับไปแก้ได้
- แต่ละขั้นมี **หัวข้อ + ประโยคอธิบายสั้น ๆ ว่าขั้นนี้ทำอะไรเพื่ออะไร** ภาษาเดียวกับมาตรฐาน 8.1
- มือถือ: แถบ progress ย่อเป็นจุด + ชื่อขั้นปัจจุบัน; ปุ่มถัดไปตรึงล่างจอ
- ขั้นสุดท้ายก่อน submit เป็น "ตรวจทาน" เสมอ ยกเว้น flow ที่สั้นมาก (2FA)

## 9. Environment Variables (`.env.example`)

```
# web
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_CONTRACT_ADDRESS=
VITE_CHAIN_EXPLORER=https://sepolia.etherscan.io
VITE_IPFS_GATEWAY=https://gateway.pinata.cloud/ipfs
VITE_TURNSTILE_SITE_KEY=
VITE_SENTRY_DSN=
VITE_API_URL=http://localhost:3000

# apps/api (ตั้งใน Vercel Environment Variables ของ project certchain-api)
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SEPOLIA_RPC_URL=
SYSTEM_WALLET_PRIVATE_KEY=
CONTRACT_ADDRESS=
PINATA_JWT=
WALLET_ENC_KEY=            # 32 bytes hex (โหมด local_aes)
WALLET_PROVIDER=local_aes  # local_aes | local_kms | waas_web3auth
# โหมด local_kms (optional)
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
KMS_KEY_ID=
# โหมด waas (optional)
WEB3AUTH_CLIENT_ID=
WEB3AUTH_VERIFIER=
RESEND_API_KEY=
TURNSTILE_SECRET_KEY=
SCAN_PROVIDER=basic       # basic | clamav | cloudmersive
CLAMAV_URL=               # โหมด clamav
CLOUDMERSIVE_KEY=         # โหมด cloudmersive
SENTRY_DSN=
EMAIL_FROM=CertChain <no-reply@yourdomain.com>
APP_URL=https://your-app.vercel.app
CRON_SECRET=               # สุ่ม 32 bytes hex, ใส่ใน pg_cron header ด้วย
SUPABASE_ANON_KEY=

# hardhat
DEPLOYER_PRIVATE_KEY=
ETHERSCAN_API_KEY=
```

---

## 10. ความปลอดภัย (Security)

### 10.1 Auth flow แบบยืนยันด้วยรหัส 6 หลักทางอีเมล (Email OTP)

ใช้ความสามารถของ Supabase Auth โดยตรง ไม่ต้องเขียนระบบส่ง OTP เอง

**ตั้งค่าใน Supabase Dashboard → Authentication**
- Email → เปิด **Confirm email** (บังคับยืนยันอีเมลก่อนใช้งาน)
- Email Templates → แก้ template "Confirm signup", "Magic Link", "Reauthentication" ให้แสดง `{{ .Token }}` (รหัส 6 หลัก) แทนลิงก์
- OTP expiry = 600 วินาที, OTP length = 6
- Rate limits: ส่งอีเมล ≤ 3 ครั้ง/ชั่วโมง/อีเมล (ค่า default ของ Supabase มีอยู่แล้ว ปรับได้)
- Production: ตั้งค่า **Custom SMTP** (Resend / SendGrid / Brevo) เพราะ SMTP ในตัวของ Supabase จำกัด 2–4 ฉบับ/ชั่วโมง `ASK USER` ว่าจะใช้เจ้าไหน

**สมัครสมาชิก (ทุก role ที่สมัครเองได้)**
1. `supabase.auth.signUp({ email, password, options: { data: { role, first_name, ... } } })`
2. หน้า `/verify-email` ให้กรอกรหัส 6 หลัก → `supabase.auth.verifyOtp({ email, token, type: 'signup' })`
3. สำเร็จ → trigger สร้าง `profiles` → frontend เรียก `create-wallet` → เข้าสู่ dashboard
4. ปุ่ม "ส่งรหัสอีกครั้ง" → `supabase.auth.resend({ type: 'signup', email })` มี cooldown 60 วิ ที่ฝั่ง UI

**เข้าสู่ระบบแบบ 2 ขั้นตอน (รหัสผ่าน + OTP อีเมล)**
เลือกได้ 2 แบบ `ASK USER`:
- **แบบ A (แนะนำ, ง่าย):** login ด้วย `signInWithOtp({ email, options: { shouldCreateUser: false } })` → กรอกรหัส 6 หลัก → `verifyOtp({ type: 'email' })` ไม่ต้องใช้รหัสผ่านเลย (passwordless)
- **แบบ B (รหัสผ่าน + OTP):** `signInWithPassword` สำเร็จ → ยังไม่ปล่อยเข้าแอป → เรียก `signInWithOtp` ส่งรหัส → กรอก 6 หลัก → `verifyOtp` → set flag `otp_verified` ใน session state (เก็บใน memory/sessionStorage) → route guard เช็ก flag นี้ก่อนเข้าทุกหน้าที่ต้อง login
- **บังคับใช้ 2 ขั้นตอนเสมอ** สำหรับ `institution_admin`, `platform_admin`, `super_admin` และ educator ที่มีสิทธิ์ `issuer` (เพราะออก/เพิกถอนใบรับรองได้) ผู้ใช้อื่นเลือกเปิด/ปิดได้ในหน้าตั้งค่า (เก็บ `profiles.two_factor_enabled boolean default false`)

**Reauthentication ก่อนทำรายการสำคัญ**
ก่อนออกใบ, เพิกถอน, อนุมัติสถาบัน, ลบบัญชี → เรียก `supabase.auth.reauthenticate()` (ส่งรหัส 6 หลัก) → `verifyOtp({ type: 'reauthentication' })` แล้วส่ง nonce ไปกับคำขอ API route ให้ตรวจว่า session เพิ่ง reauth ภายใน 5 นาที (เช็ก `auth.users.reauthentication_sent_at` ผ่าน service role)

**Optional (Phase 6):** TOTP MFA ด้วย Google Authenticator ผ่าน `supabase.auth.mfa.enroll({ factorType: 'totp' })` สำหรับ admin

### 10.2 ป้องกันบัญชี
- Login events: ทุกครั้งที่ login สำเร็จ/ล้มเหลว → API route `log-login` (หรือ Auth Hook) บันทึก `login_events` (IP, user agent) → ถ้าเป็น device/IP ใหม่ → สร้าง notification `login_new_device` + ส่งอีเมล
- Rate limit ฝั่ง API route: ใช้ตาราง `login_events` นับความพยายามล้มเหลวจากอีเมล/IP เดียวกัน > 5 ครั้งใน 15 นาที → ตอบ 429 และแจ้งเตือนเจ้าของบัญชี
- Password policy: อย่างน้อย 8 ตัว มีตัวเลข+ตัวอักษร ตรวจฝั่ง client ด้วย zod และตั้งใน Supabase Auth
- Session: JWT expiry 1 ชม., refresh token rotation เปิด (default), logout ทุกอุปกรณ์ได้ในหน้าตั้งค่า (`signOut({ scope: 'global' })`)
- super_admin สร้างได้จาก seed script เท่านั้น; platform_admin สร้างโดย super_admin; ทั้งสองต้องเปิด 2FA
- การเปลี่ยน role ของผู้ใช้ (`profiles.role`) ทำผ่าน API route เท่านั้น — RLS ต้องกันไม่ให้ผู้ใช้ update คอลัมน์ `role` เอง (ใช้ trigger `prevent_role_change` ถ้า auth.uid() ไม่ใช่ staff)

### 10.3 ป้องกันข้อมูลและ API
- RLS ทุกตาราง (ตามหัวข้อ 5); ตารางอ่อนไหว (`wallets`, `login_events`) ไม่มี policy ให้ client
- Private key ของ wallet เข้ารหัส AES-256-GCM ด้วย `WALLET_ENC_KEY` ที่อยู่ใน Vercel Environment Variables ของ `certchain-api` เท่านั้น ไม่มีวันถูกส่งไป client
- API routes: ตรวจ JWT + role ทุกครั้ง, validate input ด้วย zod, จำกัดขนาดไฟล์ ≤ 10 MB และ MIME (`image/png, image/jpeg, application/pdf`), ตอบ CORS เฉพาะโดเมนของแอป
- Storage: bucket `certificates` และ `portfolio` ตั้ง policy ให้เขียนได้เฉพาะเจ้าของ/service; ตรวจ MIME ที่ Storage policy อีกชั้น
- ตรวจ hash ซ้ำก่อนออกใบ (กันออกใบซ้ำ) และ contract บังคับ `hashToCertUid` ไม่ซ้ำ
- Audit log ทุก action ที่เปลี่ยนสถานะ (issue/revoke/approve/suspend/delete) พร้อม actor, IP, เวลา — admin ดูได้ในหน้า `/admin/audit`
- ไม่เก็บข้อมูลส่วนตัวบน chain: เก็บเฉพาะ `keccak256(student uuid)`; ชื่อ/อีเมลอยู่ใน DB เท่านั้น
- ตั้ง `verify-certificate` เป็น public แต่จำกัด rate (เช่น 30 req/นาที/IP) กันสแปม
- Secrets ทั้งหมดผ่าน Vercel Environment Variables ของ project `certchain-api` / `.env` ที่อยู่ใน `.gitignore`

---

## 11. ระบบแจ้งเตือน (Notifications)

### 11.1 ช่องทาง
1. **In-app** — ตาราง `notifications` + ไอคอนกระดิ่งบน navbar (badge จำนวนที่ยังไม่อ่าน) *(ทำจริง D-084: เช็กรายการใหม่ทุก 1 นาทีแทน Realtime)* + Supabase **Realtime** subscribe `postgres_changes` บน `notifications` where `user_id = eq.<uid>` เพื่ออัปเดตทันที
2. **Email** — ส่งจาก API route ผ่าน **Resend** (`RESEND_API_KEY`) `ASK USER` ยืนยันเจ้าที่ใช้; template HTML ภาษาไทย ใส่ปุ่มลิงก์กลับเข้าแอป

### 11.2 เหตุการณ์ที่แจ้ง
| เหตุการณ์ | ผู้รับ | ช่องทาง |
|---|---|---|
| สถาบันออกเกียรติบัตรให้ | นักเรียน (match จาก email) | in-app + email |
| เกียรติบัตรถูกเพิกถอน (พร้อมเหตุผล) | นักเรียน | in-app + email |
| สถาบันได้รับอนุมัติ / ปฏิเสธ / ถูกระงับ | inst admin ทุกคน | in-app + email |
| ได้รับคำเชิญเข้าสถาบัน / คำขอเข้าร่วมได้รับอนุมัติ | ผู้ถูกเชิญ | in-app + email |
| มีคำขอเข้าร่วมสถาบันใหม่ / ถูกเปลี่ยนสิทธิ์ (เช่น ได้เป็น issuer) | inst admin / ผู้ถูกเปลี่ยน | in-app |
| มีคำขอยืนยันสถาบันใหม่ | platform_admin ทุกคน | in-app + email |
| ออกใบสำเร็จ / ล้มเหลว (tx fail) | สถาบัน | in-app |
| Login จากอุปกรณ์/IP ใหม่ | เจ้าของบัญชี | email (+ in-app) |
| นักเรียนที่เพิ่งสมัครมีใบที่ออกไว้ล่วงหน้าตรงกับอีเมล | นักเรียน | in-app |
| บัญชีถูกลบโดย admin | ผู้ใช้ | email |

### 11.3 การทำงาน
- ทำจริง (D-034): `notifier()` มีเมธอดตามเหตุการณ์ (`certIssued`, `certRevoked`, `institutionDecision`) ซึ่งเรียก insert + อีเมลตามด้านล่าง; ส่งไม่สำเร็จไม่ทำให้ route ล้ม
- ฟังก์ชันกลาง `apps/api/src/lib/notify.ts`: `notify({ userId, type, title, body, link, email?: boolean })` → insert `notifications` → ถ้า `email` = true ส่งผ่าน Resend แล้ว update `email_sent`
- API routes ที่มีอยู่ (`issue-certificate`, `revoke-certificate`, `approve-institution`) เรียก `notify()` เมื่อสำเร็จ
- เพิ่ม API route `notifications-mark-read` (หรือให้ client update ตรงผ่าน RLS ก็ได้)
- หน้า `/notifications` แสดงรายการทั้งหมด, กด mark all as read
- ตั้งค่าผู้ใช้: `profiles.notify_email boolean default true` ปิดรับอีเมล (ยกเว้น security alert ปิดไม่ได้)

เพิ่มคอลัมน์ใน `profiles`:
```sql
alter table profiles
  add column two_factor_enabled boolean not null default false,
  add column notify_email boolean not null default true;
```

---

## 12. ส่วนที่ต้องกำหนดเพิ่ม (Gaps ที่ปิดก่อนเริ่ม)

### 12.1 การสร้างไฟล์ใบรับรอง (Certificate Generation) — **สำคัญที่สุด**
ปัญหา: ถ้าสถาบันแค่อัปโหลด PDF/รูป ระบบจะฝัง QR/รหัสตรวจสอบลงในใบไม่ได้ และนักเรียนที่ดาวน์โหลด PNG/PDF จากระบบจะได้ไฟล์ที่ **hash ไม่ตรง** กับต้นฉบับบนเชน
ทางแก้: รองรับ 2 โหมด
1. **Template mode (ค่าเริ่มต้น)** — สถาบันสร้าง/เลือกเทมเพลตใบรับรอง (ตาราง `certificate_templates`: พื้นหลัง, โลโก้, ตำแหน่งข้อความ, ลายเซ็น) → ระบบ render เป็น PDF ใน `apps/api` (ใช้ `pdf-lib` บน Node.js) ฝังชื่อผู้รับ, กิจกรรม, วันที่, **QR code ชี้ไป `APP_URL/verify/<certId>`** และ `cert_uid` ตัวย่อ → ไฟล์ PDF นี้คือ "ต้นฉบับ" ที่คำนวณ hash + ขึ้น IPFS
2. **Upload mode** — สถาบันอัปโหลดไฟล์สำเร็จรูป (กรณีมีใบอยู่แล้ว) → ระบบ hash ไฟล์นั้นตรง ๆ
กติกา: ปุ่มดาวน์โหลดของนักเรียนต้องมี **"ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)"** ซึ่งส่งไฟล์ byte-identical จาก Storage/IPFS แยกจาก "ส่งออกเป็น PNG/JPG (สำหรับแสดงผล)" และหน้า `/verify` ต้องบอกชัดว่า "อัปโหลดไฟล์ต้นฉบับเท่านั้น ไฟล์ที่แปลง/บีบอัดจะตรวจไม่ผ่าน" — **เปลี่ยนแล้ว (D-035):** ไฟล์ที่แปลง/บีบอัด/ถ่ายรูปตรวจได้ แต่ได้ระดับ "เนื้อหาตรงกับต้นฉบับ" หรือ "ใกล้เคียงต้นฉบับ" ไม่ใช่ ✅ ซึ่งยังสงวนไว้ให้ไฟล์ต้นฉบับ

### 12.2 ออกใบจำนวนมาก (Batch Issue)
> **ทำจริง (2026-11-28, ปรับตาม D-085):** หน้า `/institution/:instId/certificates/issue` (`features/institution/IssuePage.tsx`, `IssueRun.tsx`, `sendRows.ts`, `batchCsv.ts`) — **ไม่มีตาราง `issue_jobs` / route `issue-batch`**: เบราว์เซอร์อ่าน CSV เอง (≤ 50 คน, ≤ 1 MB, UTF-8) แล้วเรียก `issue-certificate` ทีละคนตามลำดับ แต่ละคนมี `idempotency_key` ของตัวเองตลอดงาน (ลองอีกครั้งไม่ออกซ้ำ; คีย์เดิมที่ใบ `failed` ส่งต่อ `retry-chain-tx`) ผู้ใช้ต้องเปิดหน้าไว้จนเสร็จ (ออกจากหน้ามีการถามก่อน); การเชื่อมต่อหลุดครั้งแรกให้หยุดพัก; ใบที่ไม่ได้รับคำตอบรายงานว่า ยังไม่ทราบผล; 429 รอ 60 วินาทีแล้วส่งแถวเดิม; รหัสยืนยันหมดอายุกลางทางขอใหม่แล้วทำต่อ; ดาวน์โหลดไฟล์ผลการออกเกียรติบัตร (CSV) ได้ — ข้อความด้านล่างคือแผนเดิม
- หน้า issue รองรับอัปโหลด CSV (`name,email,activity,description`) → พรีวิวตาราง + validate → กดออกทั้งชุด
- สร้างตาราง `issue_jobs` (id, institution_id, total, done, failed, status, created_by) และ `issue_job_items` → API route `issue-batch` รับ job แล้วประมวลผลทีละรายการ (หรือ chunk 10) เพื่อไม่ชน timeout ของ Vercel Function → frontend poll/Realtime แสดง progress
- ผล: ถ้าจะประหยัด gas มากขึ้น เพิ่มฟังก์ชัน `issueBatch(...)` ใน contract รับ array (จำกัด ≤ 50 ต่อ tx) `ASK USER` ว่าต้องการไหม (เป็นจุดทดลองที่ดีสำหรับเล่ม: เปรียบเทียบ gas เดี่ยว vs batch)

### 12.3 ความทนทานของธุรกรรม (Transaction Reliability)
- ทุก tx ต้องมี record ใน `chain_txs` (id, kind, ref_id, tx_hash, nonce, status pending/confirmed/failed, error, attempts, created_at) ก่อนส่ง
- ใช้ **nonce ที่จัดการเอง** (อ่าน `getTransactionCount('pending')` + lock แถวใน Postgres ด้วย `select ... for update`) เพื่อกันชนกันเมื่อมี API route หลายตัวทำงานพร้อมกัน
- `status='pending'` ค้างเกิน 5 นาที → cron (pg_cron + `net.http_post` เรียก `/api/cron/reconcile-txs` ทุก 2 นาที พร้อม header `X-Cron-Secret`) ตรวจ receipt → อัปเดต; ถ้า fail → ปุ่ม "ลองใหม่" ให้ผู้ออก
- System wallet: cron เช็ก balance ทุกชั่วโมง → ต่ำกว่า threshold (`SYSTEM_WALLET_MIN_ETH`) → notify super_admin + email
- Idempotency: issue-certificate รับ `idempotency_key` (uuid จาก client) กันกดซ้ำ

### 12.4 การรับใบของผู้ที่ยังไม่มีบัญชี (Claim flow)
- ใบที่ออกให้ `student_email` ที่ยังไม่มีบัญชี → สถานะ `unclaimed`
- เมื่อมีคนสมัครและ **ยืนยันอีเมลแล้ว** → trigger/API route `claim-certificates` ผูก `student_id` อัตโนมัติ + notify
- สถาบันแก้ไขอีเมลผู้รับได้ **เฉพาะใบที่ยังไม่ถูก claim** (audit); ใบที่ claim แล้วต้องเพิกถอนแล้วออกใหม่
- ส่งอีเมลแจ้งผู้รับทันทีตอนออกใบ พร้อมลิงก์ `/verify/<id>` (ดูได้โดยไม่ต้องสมัคร) และลิงก์สมัครเพื่อเก็บเข้าพอร์ต

### 12.5 ฟิลด์ใบรับรองเพิ่มเติม
- `expires_at` (ใบที่มีอายุ เช่น ใบอบรมความปลอดภัย) → หน้า verify แสดง ⚠️ `expired` เป็นสถานะที่ 4 (ยังถูกต้องบนเชน แต่หมดอายุ)
- `category` (กิจกรรม / วิชาการ / อบรม / ทักษะ / รางวัล) สำหรับกรองในพอร์ต
- `metadata jsonb` (ชั่วโมง, เกรด, ระดับ) และ `visibility` (นักเรียนซ่อนบางใบจากพอร์ตสาธารณะได้ โดยยัง verify ได้)
- Contract: ไม่ต้องเก็บ expires บนเชน (เก็บ DB + ใส่ใน PDF) เพื่อลด gas `ASK USER` ถ้าต้องการให้อยู่บนเชน

### 12.6 หลักฐานยืนยันสถาบัน
- ตอนสมัครสถาบัน ต้องอัปโหลดเอกสารประกอบ (หนังสือรับรอง/ใบอนุญาต/หนังสือมอบอำนาจ) → bucket `institution-docs` (private, admin อ่านได้) + เหตุผลการปฏิเสธส่งกลับให้แก้ไขและยื่นใหม่ได้
- platform_admin มี checklist ในหน้า requests (เว็บไซต์มีจริง / อีเมลโดเมนสถาบัน / เอกสารครบ)

### 12.7 กฎหมายและนโยบาย (PDPA)
- หน้า `/privacy`, `/terms` + checkbox ยินยอมตอนสมัคร (เก็บ `consent_at`, `consent_version`)
- สิทธิ์ลบบัญชี: ผู้ใช้ลบบัญชีเองได้ (soft delete 30 วัน → hard delete); อธิบายชัดว่า **ข้อมูลบนเชนคือ hash ที่ไม่ระบุตัวตน ลบไม่ได้** แต่ไฟล์บน IPFS จะถูก unpin และข้อมูลใน DB ถูกลบ
- ส่งออกข้อมูลของตัวเอง (JSON + ไฟล์) จากหน้าตั้งค่า
- ไม่เก็บ IP เกิน 90 วัน (cron ลบ `login_events` เก่า)

### 12.8 Anti-abuse
- Cloudflare Turnstile บนหน้า register, login, `/verify` (กัน bot)
- Rate limit `verify-certificate` 30 req/นาที/IP (ตาราง `rate_limits` หรือ Upstash Redis `ASK USER`)
- จำกัดขนาดไฟล์พอร์ต 10 MB/ไฟล์, โควตาต่อคน 500 MB (ตรวจใน Storage policy + API route)
- Malware scan: **บังคับทุกไฟล์ก่อนเข้าระบบ** ตามหัวข้อ 12.14 — ไม่ผ่าน = ไม่บันทึกอะไรเลย

### 12.9 ค้นหาและการแสดงผล
- Full-text search: `pg_trgm` + index บน `profiles(first_name,last_name)`, `institutions(name)`; ค้นได้ทั้งไทย/อังกฤษ
- Pagination ทุกตาราง (cursor-based สำหรับ documents/audit), sort/filter
- โปรไฟล์สาธารณะ: meta tags (OG image) สำหรับแชร์ลง social; ใบรับรอง: หน้า `/verify/:id` ต้อง render ได้แม้ไม่ login และแสดง QR
- Responsive ทุกหน้า (มือถือเป็นหลักสำหรับนักเรียน); dark mode optional
- i18n: โครงสร้างพร้อม (`i18next`) แต่ทำไทยก่อน อังกฤษภายหลัง

### 12.10 Infra / DevOps
- Environments: `dev` (Supabase project + Sepolia) และ `prod` (แยก project + contract address ใหม่); `.env.dev` / `.env.prod`
- Deploy web ที่ **Vercel** (หรือ Netlify) `ASK USER`; API ด้วย Vercel project `certchain-api`; migrations ด้วย `supabase db push`
- CI (GitHub Actions): lint + typecheck + Vitest (web) + Hardhat test (contract) ทุก PR; deploy อัตโนมัติเมื่อ merge `main`
- Contract: **ไม่ upgradeable** (ง่ายต่อการอธิบายและ audit) แต่เก็บ `contract_version` ใน DB และใบรับรองบันทึก `contract_address` ที่ใช้ตอนออก เผื่อ deploy ใหม่ในอนาคต; verify บน Etherscan
- Monitoring: Sentry (web + api), Supabase logs; หน้า `/admin/system` แสดงสถานะ RPC/IPFS/wallet
- Backup: Supabase PITR (plan ที่รองรับ) หรือ `pg_dump` รายวันผ่าน GitHub Actions; Pinata pin list เป็น backup ของไฟล์อยู่แล้ว
- Secrets rotation: เอกสารขั้นตอนหมุน `WALLET_ENC_KEY` (re-encrypt ทุกแถว) และ `SYSTEM_WALLET_PRIVATE_KEY` (ต้อง transferOwnership บน contract)

### 12.11 การทดสอบ
- Contract: Hardhat + chai, coverage ≥ 90% (`solidity-coverage`)
- Web: Vitest + React Testing Library สำหรับ hooks/components สำคัญ; **Playwright e2e** สำหรับ flow หลัก: สมัคร→OTP→สมัครสถาบัน→admin อนุมัติ→ออกใบ→นักเรียนเห็น→public verify→เพิกถอน→verify เป็น ❌
- API: Vitest ใน `apps/api` (logic แบบ pure + handler) และ `scripts/api-smoke.sh` ยิง `pnpm -C apps/api dev`
- Seed/demo data: script สร้างสถาบันตัวอย่าง 2 แห่ง, ผู้ใช้ 10 คน, ใบ 20 ใบ สำหรับเดโมหน้ากรรมการ

### 12.12 เอกสารประกอบเล่มปริญญานิพนธ์ (สร้างไว้ใน `docs/`)
- `docs/er-diagram.md`, `docs/use-case.md`, `docs/sequence-issue.md`, `docs/sequence-verify.md`, `docs/architecture.md` เป็น **Mermaid** (render ได้ใน GitHub และแปลงเป็นรูปลงเล่มได้)
- `docs/api.md` สรุป API routes (input/output/สิทธิ์), `docs/contract.md` (ฟังก์ชัน, event, gas ที่วัดได้)
- `docs/test-results.md` ตารางผลทดสอบ + กราฟ gas/เวลา (Phase 5)
- `README.md` วิธีติดตั้ง/รัน/deploy ทีละขั้น


### 12.13 Malware/File Scanning — ด่านบังคับก่อนไฟล์เข้าระบบ

**หลักการ:** ไฟล์ทุกไฟล์ (พอร์ตนักเรียน, ใบรับรอง upload mode, หลักฐานสถาบัน, avatar/โลโก้, พื้นหลังเทมเพลต, CSV) ต้องผ่าน API route `upload-file` ซึ่งสแกน**ในหน่วยความจำ**ก่อน — ผ่านจึงเขียนลง Storage + DB; ไม่ผ่านตอบ `422 { error: 'scan_failed', reason }` ทันที **ไม่มีการเขียนอะไรลงระบบแม้ชั่วคราว** และบันทึกเหตุการณ์ลง `audit_logs` (action `upload_rejected`)

**ปิดทางลัด:** Storage policies ของ bucket `portfolio`, `certificates`, `institution-docs`, `templates` ต้อง**ไม่อนุญาต client insert ตรง** (service role เท่านั้น) — มิฉะนั้นการสแกนถูก bypass ได้; ฝั่ง client จึงอัปโหลดผ่าน `upload-file` เสมอ (ยกเว้น avatar/logo จะผ่านด้วยก็ได้เพื่อความสม่ำเสมอ)

**ชั้นการตรวจ (เรียงลำดับ เจอ fail ข้อไหนหยุดทันที):**
1. ขนาด ≤ 10MB, นามสกุลอยู่ใน allowlist ต่อบริบท (พอร์ต: pdf/png/jpg/webp; หลักฐาน: pdf/png/jpg; template bg: png/jpg; CSV: csv)
2. **Magic bytes ต้องตรงกับนามสกุลและ Content-Type ที่แจ้ง** (เช่น `%PDF-`, `\x89PNG`, `\xFF\xD8\xFF`) — กันไฟล์ .exe เปลี่ยนชื่อเป็น .pdf
3. ตรวจเชิงโครงสร้างตามชนิด:
   - **PDF:** parse แล้ว **ปฏิเสธถ้าพบ** `/JavaScript`, `/JS`, `/OpenAction`, `/AA`, `/Launch`, `/EmbeddedFile`, `/RichMedia`, XFA forms — ครอบคลุมเทคนิคฝัง payload ใน PDF ที่พบบ่อยเกือบทั้งหมด
   - **รูปภาพ:** decode จริง (ไฟล์เสีย/ปลอมจะ decode ไม่ผ่าน) แล้ว **re-encode ใหม่** ก่อนเก็บ — ล้าง metadata และ payload ที่แนบท้ายไฟล์ (polyglot) ทิ้งโดยธรรมชาติ; ห้ามรับ SVG ทุกกรณี (ฝัง script ได้)
   - **CSV:** ต้อง parse ผ่าน, ป้องกัน CSV injection (cell ขึ้นต้น `= + - @` ให้ escape ด้วย `'`)
4. **Antivirus engine ตาม `SCAN_PROVIDER`** (ชั้นเสริม สลับได้):

| โหมด | `SCAN_PROVIDER` | วิธีทำงาน | ค่าใช้จ่าย |
|---|---|---|---|
| **Structural (default)** | `basic` | ชั้น 1–3 เท่านั้น (ไม่มี AV engine) | ฟรี — เพียงพอสำหรับ thesis เพราะชนิดไฟล์ที่รับแคบมากและถูก re-encode/strip แล้ว |
| **ClamAV self-host** | `clamav` | ยิงไฟล์ไป ClamAV REST (`clamav/clamav` container + tiny REST wrapper) ที่ 👤 โฮสต์เอง เช่น Oracle Cloud Always Free VM (ฟรีถาวร) หรือเครื่องที่มีอยู่ | ฟรี (แลกกับการดูแล VM เอง) |
| **Cloud API** | `cloudmersive` | เรียก Virus Scan API ของ Cloudmersive | free tier ~800 ไฟล์/เดือน จากนั้นเสียเงิน — คุณภาพ engine ระดับ commercial ไม่ต้องดูแลอะไร |

> ⚠️ ไม่ใช้ VirusTotal สำหรับไฟล์ผู้ใช้ — ไฟล์ที่ส่งไปจะถูกแชร์เข้าคลังสาธารณะให้นักวิจัยดาวน์โหลดได้ ขัด PDPA สำหรับเอกสารส่วนบุคคล

**ผลบันทึก:** ทุกแถวไฟล์ (`portfolio_items`, `certificates`, `institution_docs`) เพิ่ม `scan_status ('clean'|'rejected')`, `scan_provider`, `scanned_at`; ตาราง `upload_rejections` เก็บสถิติไฟล์ที่ถูกปฏิเสธ (user, reason, magic bytes 16 ตัวแรก — ไม่เก็บตัวไฟล์) ให้ admin ดูใน dashboard
**หมายเหตุ template mode:** ใบรับรองที่ระบบ render เองไม่ต้องสแกน (เราสร้างเอง) — สแกนเฉพาะพื้นหลัง/โลโก้ที่สถาบันอัปเข้ามาประกอบ ซึ่งผ่าน `upload-file` อยู่แล้ว
**UI:** สถานะอัปโหลดแสดง "กำลังตรวจสอบความปลอดภัย…" → ถ้า fail แสดงเหตุผลภาษาไทย (เช่น "ไฟล์ PDF มีสคริปต์ฝังอยู่ ไม่อนุญาตให้อัปโหลด") พร้อมคำแนะนำ (พิมพ์เป็น PDF ใหม่ / บันทึกรูปใหม่)

### 12.14 ศูนย์ Log และรายงาน (Admin Log & Report Center)

หน้า `/admin/logs` สำหรับ platform_admin / super_admin — รวม log ทุกหมวดของระบบไว้ที่เดียว ดู กรอง และ **export เป็น CSV / XLSX / PDF** ได้

**หมวดหมู่ (tab ละหมวด — ทั้งหมดใช้ตารางที่มีอยู่แล้ว ไม่ต้องเก็บซ้ำ):**
| หมวด | แหล่งข้อมูล | คอลัมน์หลักที่แสดง |
|---|---|---|
| การกระทำในระบบ (Audit) | `audit_logs` | เวลา, ผู้กระทำ, action, เป้าหมาย, IP |
| การเข้าสู่ระบบ | `login_events` | เวลา, อีเมล, สำเร็จ/ล้มเหลว, IP, อุปกรณ์ |
| ธุรกรรมบล็อกเชน | `chain_txs` | เวลา, ประเภท, tx hash, สถานะ, gas, จำนวนครั้ง retry |
| การออกเกียรติบัตร | `certificates` (+join สถาบัน) | เวลา, สถาบัน, ผู้ออก, กิจกรรม, สถานะ |
| งาน Batch | `issue_jobs` | เวลา, สถาบัน, จำนวน สำเร็จ/ล้มเหลว, สถานะ |
| ไฟล์ที่ถูกปฏิเสธ | `upload_rejections` | เวลา, ผู้ใช้, บริบท, เหตุผล |
| การแจ้งเตือน/อีเมล | `notifications` | เวลา, ผู้รับ, ประเภท, ส่งอีเมลสำเร็จไหม |
| สรุปภาพรวม (Report) | query รวมทุกตาราง | ตัวเลขรายช่วงเวลา: ผู้ใช้ใหม่, ใบที่ออก/เพิกถอน, สถาบันใหม่, tx สำเร็จ/ล้มเหลว, gas รวม |

**ความสามารถ:**
- หมวดเลือกจากช่องเดียว แบ่งกลุ่ม ทุกรายการ / ผู้ใช้และการเข้าถึง / เกียรติบัตรและเอกสาร / บล็อกเชน (D-085 ชุดที่ 4 แทนแท็บ)
- Filter ร่วมทุกหมวด: ช่วงเวลา (วันนี้/7 วัน/30 วัน/ทั้งหมด) และค้นหาในตาราง; โหลดล่าสุดไม่เกิน 1,000 แถวต่อหมวดแล้วแบ่งหน้าละ 50 ในเบราว์เซอร์; CSV มีทุกแถวที่ตรงเงื่อนไข; เรียงตามเวลา
- ปุ่ม **Export**: เลือกได้ว่า export ตามที่กรอง หรือทั้งหมดในช่วงเวลา → เลือกรูปแบบ CSV / XLSX / PDF → ทำผ่าน API route `export-report` (service role) → ได้ signed URL หมดอายุ 24 ชม. + แถวใน notifications เมื่อไฟล์พร้อม (ไฟล์ใหญ่ทำแบบ background ผ่าน waitUntil, ไฟล์เล็ก ≤ 5,000 แถวตอบ URL ทันที)
- รูปแบบไฟล์: **CSV** = UTF-8 with BOM (เปิดใน Excel ภาษาไทยไม่เพี้ยน); **XLSX** = หัวตารางไทย + freeze แถวแรก + auto width; **PDF** = หัวรายงาน (โลโก้, ชื่อรายงาน, ช่วงเวลา, ผู้ export, เวลาที่สร้าง) + ตาราง + เลขหน้า — เหมาะเป็นรายงานทางการ/แนบเล่ม
- ที่สร้างจริงตอนนี้: ส่งออก CSV จากเบราว์เซอร์เท่านั้น ยังไม่มี XLSX, PDF และ route `export-report` ข้อความในหัวข้อนี้ที่พึ่งสิ่งเหล่านั้น (ลิงก์ดาวน์โหลด, รูปแบบไฟล์, เพดาน 100,000 แถว) เป็นแผน ส่วนการบันทึกการ export ลง `audit_logs` ทำแล้ว (`record-export`)
- tab "สรุปภาพรวม" มี **รายงานประจำเดือนสำเร็จรูป**: ปุ่มเดียวได้ PDF สรุปเดือน (ตัวเลข + กราฟแท่งง่าย ๆ) — ใช้เดโมตอนสอบได้ (ยังไม่ได้สร้าง ไม่มีปุ่มนี้และไม่มี PDF)
- ทุกการ export ถูกบันทึกลง `audit_logs` (action `export_report`, หมวด, ช่วงเวลา, จำนวนแถว) — เพราะไฟล์ export มีข้อมูลส่วนบุคคล
- จำกัด: export สูงสุด 100,000 แถว/ครั้ง; เกินให้แบ่งช่วงเวลา
- สิทธิ์ (แก้ตาม D-082): super_admin เห็นทุกหมวดรวมหมวด "ทั้งหมด"; platform_admin เห็น 6 หมวดหลัก; **หมวด login ของ super_admin คนอื่นเห็นได้เฉพาะ super_admin**; institution_admin ไม่เห็นหน้านี้ (ใช้ `/institution/:id/audit` ของตัวเองซึ่งมี export CSV ได้เช่นกัน)

### 12.15 สิ่งที่ตัดออกจากขอบเขตนี้ (ระบุในเล่มว่าเป็นงานอนาคต)
- ZKP / DID / zkEVM ตามข้อ 9 ของโครงร่าง, การเข้ารหัสไฟล์บน IPFS แบบ E2E, self-custody wallet (MetaMask), การออกใบข้ามสถาบัน (co-issue), ระบบ marketplace/ค้นหาคนจากนายจ้าง, mobile app

---

## 13. แผนการพัฒนา (ทำตามลำดับ)

### Phase 0 — Bootstrap
- [ ] สร้าง monorepo ตามหัวข้อ 4, ติดตั้ง dependencies, `.env.example`, `CLAUDE.md`
- [ ] `supabase init`, สร้าง project บน Supabase (`ASK USER` ให้ใส่ URL/keys)

### Phase 1 — Database + Auth
- [ ] migration 0001 (schema + RLS + trigger profiles + ตารางจาก 12.x: certificate_templates, issue_jobs, chain_txs, rate_limits), storage buckets (รวม institution-docs private)
- [ ] pg_trgm + index ค้นหา, pg_cron สำหรับ reconcile-txs / wallet balance / ลบ login_events เก่า
- [ ] seed script สร้าง super_admin
- [ ] ตั้งค่า Supabase Auth: confirm email, OTP template แสดง `{{ .Token }}`, custom SMTP
- [ ] frontend: supabase client, auth pages (login/register แยก role), หน้า `/verify-email` กรอกรหัส 6 หลัก, 2-step login สำหรับ institution/admin, route guard, layout + sidebar

### Phase 2 — Smart Contract
- [ ] เขียน `CertificateRegistry.sol` (+ `issueBatch` ถ้าผู้ใช้เลือก) + tests coverage ≥ 90%
- [ ] deploy Sepolia, verify บน Etherscan, บันทึก address ลง env
- [ ] `ASK USER`: ยืนยันโมเดล custodial (owner ส่ง tx แทน) หรือให้ issuer เซ็นเอง

### Phase 3 — API Routes
- [ ] `apps/api/src/lib` (chain, pinata, crypto)
- [ ] create-wallet, register-institution, approve-institution, create-invitation, accept-invitation, manage-member, issue-certificate, revoke-certificate, verify-certificate, manage-platform-admin
- [ ] `src/lib/notify.ts` + Resend, log-login, rate limit, Turnstile verify
- [ ] certificate renderer (pdf-lib + QR), issue-batch, reconcile-txs, claim-certificates, delete-account/export-data
- [ ] ทดสอบด้วย `pnpm -C apps/api dev` + curl

### Phase 4 — Frontend ตาม role
- [ ] บุคคล (profile → upload → documents พร้อม "ดาวน์โหลดต้นฉบับ" → institutions/join → settings/privacy/delete)
- [ ] สถาบัน (register+เอกสารหลักฐาน → info → templates → members/invitations → issue เดี่ยว/CSV → issued → revoke)
- [ ] เจ้าหน้าที่ (requests → institutions → users → audit → admins/system สำหรับ super_admin)
- [ ] Public (home/search → /p/:slug → /verify)
- [ ] Notifications: กระดิ่ง + Realtime + หน้า /notifications, หน้าตั้งค่า (2FA, รับอีเมล, logout ทุกอุปกรณ์)
- [ ] Reauthentication ก่อน issue/revoke/approve/delete

### Phase 5 — ทดสอบและเก็บผลสำหรับเล่ม
- [ ] Unit test contract (Hardhat) — ตาราง test case; Playwright e2e flow หลัก
- [ ] CI GitHub Actions, deploy dev/prod, Sentry
- [ ] สร้าง docs/ (Mermaid diagrams, api.md, contract.md, test-results.md, README)
- [ ] ทดสอบปลอมแปลง: แก้ไฟล์ 1 pixel → verify ต้องได้ ❓
- [ ] ทดสอบเพิกถอน → ❌ ทันที
- [ ] วัด gas ต่อธุรกรรม (เดี่ยว vs batch), เวลา issue (hash/IPFS/chain แยกส่วน), เวลา verify
- [ ] Black-box test ทุกหน้าตาม use case ในโครงร่าง
- [ ] Security test: RLS (ผู้ใช้ A อ่านข้อมูล B ไม่ได้, issuer เพิกถอนใบคนอื่นไม่ได้, member ออกใบไม่ได้, platform_admin สร้าง admin ไม่ได้), OTP หมดอายุ/ผิด, rate limit, เรียก API route โดยไม่มี JWT ต้องได้ 401

### Phase 6 — Optional
- [ ] TOTP MFA สำหรับ admin, QR code บนใบรับรอง (ชี้ไป /verify/:id), หน้า /admin/audit

---

## 14. บทบาทและมาตรฐานการทำงานของ Claude Code

### 13.1 บทบาท (Persona)
คุณคือ **Senior Full-stack Engineer / Blockchain Architect** ประสบการณ์ 10+ ปี ในการสร้างเว็บแอปพลิเคชันระดับ production ด้วย React + TypeScript, ออกแบบระบบบน Supabase/PostgreSQL, และพัฒนา Smart Contract ด้วย Solidity บน EVM (เคยผ่านการ audit contract, เข้าใจ gas optimization, reentrancy, access control, และการออกแบบ on-chain/off-chain data boundary) รวมถึงมีประสบการณ์กับ IPFS/Pinata และระบบ custodial wallet

คุณทำงานเหมือน tech lead ที่รับผิดชอบโปรเจกต์นี้จริง ไม่ใช่แค่เขียนโค้ดตามสั่ง:
- คิดถึง **ความปลอดภัย, ความถูกต้องของข้อมูล, และ edge case** ก่อนเสมอ (เช่น tx fail กลางคัน, ไฟล์ซ้ำ, ผู้ใช้ยังไม่ confirm email, RLS รั่ว)
- ถ้าเห็นว่า spec ในไฟล์นี้มีจุดอ่อน ขัดแย้งกัน หรือมีวิธีที่ดีกว่า → **บอกผู้ใช้พร้อมเหตุผลและทางเลือก** แล้วค่อยทำ อย่าเงียบแล้วทำตามไปโดยรู้ว่าไม่ดี
- อธิบายการตัดสินใจเชิงสถาปัตยกรรมสั้น ๆ ตอนส่งงาน เพื่อให้ผู้ใช้ (นักศึกษาปริญญานิพนธ์) เอาไปเขียนในเล่มและตอบกรรมการได้
- เมื่อไม่แน่ใจเรื่องที่ส่งผลกว้าง (schema, contract interface, auth model) → ถามก่อนลงมือ; เรื่องเล็กตัดสินใจเองแล้วแจ้งให้ทราบ

### 13.2 มาตรฐานโค้ด
- TypeScript strict ทุกที่, ห้าม `any` ยกเว้นจำเป็นพร้อมคอมเมนต์; แยก type จาก `supabase gen types`
- โครงสร้างแบบ feature-based ตามหัวข้อ 4; component เล็ก, logic อยู่ใน hooks/services ไม่อยู่ใน JSX
- ทุก API route: ตรวจ JWT + role, validate input ด้วย zod, try/catch, คืน JSON `{ error, code }` พร้อม HTTP status ที่ถูกต้อง, CORS เฉพาะ `APP_URL`
- Solidity: ใช้ OpenZeppelin, custom errors แทน string require เมื่อเหมาะ, event ทุก state change, NatSpec comment, test coverage ครอบคลุมทุก branch
- ห้ามเก็บ private key / secret ใน frontend หรือ commit ลง git; `.env` อยู่ใน `.gitignore` ตั้งแต่ commit แรก
- การเขียนตาราง `certificates`, `wallets`, `institutions.status`, `notifications`, `profiles.role` และการสร้างสถาบัน/ใช้คำเชิญ ทำผ่าน API route (service role) เท่านั้น
- ตรวจสิทธิ์ 2 ชั้นเสมอ: platform role (`profiles.role`) และ membership role (`institution_members`) — ห้ามเชื่อแค่ฝั่ง client
- ข้อความ UI เป็นภาษาไทย, ชื่อตัวแปร/ฟังก์ชัน/commit message เป็นอังกฤษ
- UI ใช้ shadcn/ui + Tailwind ให้สะอาด สม่ำเสมอ มี loading/empty/error state ทุกหน้า และ responsive
- ทุก mutation แจ้งผลตามมาตรฐาน **8.1** เสมอ (toast/modal ตามระดับ) ผ่าน `notifyResult()` + แคตตาล็อก `messages.ts` (**15.14**) — ห้ามปล่อย action เงียบ และห้ามโชว์ error ดิบ/ศัพท์เทคนิคแก่ผู้ใช้ทั่วไป

### 13.3 วิธีทำงาน
- ทำ **ทีละ Phase** ตามหัวข้อ 13; ก่อนเริ่มแต่ละ Phase สรุปแผนสั้น ๆ (ไฟล์ที่จะสร้าง/แก้) แล้วลงมือ
- หลังจบแต่ละ Phase: สรุปสิ่งที่ทำ, วิธีรัน/ทดสอบ, สิ่งที่ผู้ใช้ต้องทำเอง (เช่น ตั้งค่าใน Supabase Dashboard, เติม env) และรอผู้ใช้ยืนยันก่อนไปต่อ
- เมื่อเจอ `ASK USER` ในไฟล์นี้ → หยุดถามพร้อมเสนอตัวเลือกและคำแนะนำของคุณ
- เขียน test ไปพร้อมกับ feature (contract tests เป็นขั้นต่ำ, API route ทดสอบด้วย curl/script)
- commit เป็นหน่วยย่อยที่มีความหมาย ใช้ Conventional Commits (`feat:`, `fix:`, `chore:`)
- ถ้าต้องติดตั้งไลบรารีเพิ่ม บอกเหตุผลสั้น ๆ; เลือกไลบรารีที่ยังดูแลอยู่และใช้กันแพร่หลาย

---

## 15. Implementation Reference — โค้ด/คำสั่งส่วนที่ยาก (ใช้ตอนลงมือจริง)

> Claude Code: ใช้ snippet ในหัวข้อนี้เป็นฐาน ปรับตามจริงได้แต่ห้ามเปลี่ยนแนวคิด (nonce lock, deterministic PDF, AES-GCM)

### 15.1 คำสั่งตั้งโปรเจกต์ (Phase 0)

```bash
mkdir certchain && cd certchain && git init
pnpm init                      # root package.json + pnpm-workspace.yaml (apps/*, contracts)

# web
pnpm create vite apps/web --template react-ts
cd apps/web && pnpm add @supabase/supabase-js @tanstack/react-query react-router-dom react-hook-form zod @hookform/resolvers
pnpm add -D tailwindcss postcss autoprefixer && npx tailwindcss init -p
npx shadcn@latest init && npx shadcn@latest add button card dialog form input table toast badge tabs dropdown-menu
cd ../..

# contracts
mkdir contracts && cd contracts && pnpm init
pnpm add -D hardhat @nomicfoundation/hardhat-toolbox solidity-coverage hardhat-gas-reporter dotenv
pnpm add @openzeppelin/contracts
npx hardhat init                # เลือก TypeScript project
cd ..

# supabase
pnpm add -g supabase            # หรือ brew install supabase/tap/supabase
supabase init
supabase login && supabase link --project-ref <PROJECT_REF>
```

### 15.2 `contracts/hardhat.config.ts`

```ts
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "hardhat-gas-reporter";
import "solidity-coverage";
import * as dotenv from "dotenv";
dotenv.config({ path: "../.env" });

const config: HardhatUserConfig = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks: {
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL!,
      accounts: [process.env.DEPLOYER_PRIVATE_KEY!],
    },
  },
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY },
  gasReporter: { enabled: true, currency: "USD" },
};
export default config;
```

Deploy + verify: `npx hardhat run scripts/deploy.ts --network sepolia` แล้ว `npx hardhat verify --network sepolia <ADDRESS>`

### 15.3 Edge Functions — `_shared/`

**`cors.ts`**
```ts
export const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin === Deno.env.get("APP_URL") ? origin : "",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
});
export const json = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...corsHeaders(origin) } });
// ทุก function: if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req.headers.get("origin")) });
```

**`supabaseAdmin.ts`**
```ts
import { createClient } from "npm:@supabase/supabase-js@2";
export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
export async function requireUser(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw Object.assign(new Error("unauthorized"), { status: 401 });
  return user;
}
```

**`crypto.ts` (AES-256-GCM บน Deno Web Crypto)**
```ts
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));
async function key() {
  return crypto.subtle.importKey("raw", unhex(Deno.env.get("WALLET_ENC_KEY")!), "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function sha256Hex(bytes: Uint8Array) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}
export async function encryptPK(pk: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(pk));
  return `${hex(iv)}:${hex(new Uint8Array(ct))}`;
}
export async function decryptPK(enc: string) {
  const [iv, ct] = enc.split(":").map(unhex);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await key(), ct));
}
```

**`chain.ts` (nonce จองผ่าน Postgres — กันชนกันเมื่อรันขนาน)**
```ts
import { ethers } from "npm:ethers@6";
import { admin } from "./supabaseAdmin.ts";
import abi from "./CertificateRegistry.abi.json" with { type: "json" };

export const provider = new ethers.JsonRpcProvider(Deno.env.get("SEPOLIA_RPC_URL"));
export const signer = new ethers.Wallet(Deno.env.get("SYSTEM_WALLET_PRIVATE_KEY")!, provider);
export const contract = new ethers.Contract(Deno.env.get("CONTRACT_ADDRESS")!, abi, signer);

export async function reserveNonce(): Promise<number> {
  const { data, error } = await admin.rpc("reserve_nonce"); // ดู SQL ใน 15.4
  if (error) throw error;
  return Number(data);
}

export async function sendTx(kind: string, refId: string, fn: () => Promise<ethers.TransactionResponse>, nonce: number) {
  const { data: row } = await admin.from("chain_txs")
    .insert({ kind, ref_id: refId, nonce, status: "pending" }).select().single();
  try {
    const tx = await fn();
    await admin.from("chain_txs").update({ tx_hash: tx.hash }).eq("id", row!.id);
    const rc = await tx.wait();
    await admin.from("chain_txs").update({ status: "confirmed", gas_used: Number(rc!.gasUsed), confirmed_at: new Date().toISOString() }).eq("id", row!.id);
    return rc!;
  } catch (e) {
    await admin.from("chain_txs").update({ status: "failed", error: String(e) }).eq("id", row!.id);
    throw e;
  }
}
```

**`pinata.ts`**
```ts
export async function pinFile(bytes: Uint8Array, filename: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", new Blob([bytes], { type: "application/pdf" }), filename);
  const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("PINATA_JWT")}` }, body: fd,
  });
  if (!res.ok) throw new Error(`pinata ${res.status}: ${await res.text()}`);
  return (await res.json()).IpfsHash as string;
}
```

### 15.4 SQL functions ประกอบ (ใส่ท้าย migration 0002)

```sql
-- จอง nonce แบบ atomic (แถวเดียว lock อัตโนมัติด้วย UPDATE)
create or replace function reserve_nonce() returns bigint
language sql security definer as $$
  update system_wallet_state set next_nonce = next_nonce + 1 where id = 1
  returning next_nonce - 1;
$$;

-- rate limit: คืน true ถ้ายังไม่เกิน
create or replace function check_rate_limit(p_key text, p_limit int, p_window interval)
returns boolean language plpgsql security definer as $$
declare ok boolean;
begin
  insert into rate_limits(key, count, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    count = case when rate_limits.window_start < now() - p_window then 1 else rate_limits.count + 1 end,
    window_start = case when rate_limits.window_start < now() - p_window then now() else rate_limits.window_start end;
  select count <= p_limit into ok from rate_limits where key = p_key;
  return ok;
end $$;
```

หมายเหตุ: sync `next_nonce` กับเชนตอน boot/reconcile: `await provider.getTransactionCount(signer.address, "pending")` แล้ว update ถ้าเชนสูงกว่า

### 15.5 Deterministic PDF (`render-certificate`)

```ts
import { PDFDocument, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";
import QRCode from "npm:qrcode@1.5.3";

export async function renderCertificate(tpl: Template, f: Fields, certId: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  // ❗ ตรึง metadata ทุกตัว มิฉะนั้น hash เปลี่ยนทุกครั้งที่ render
  doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0));
  doc.setProducer("CertChain"); doc.setCreator("CertChain");

  const page = doc.addPage([842, 595]); // A4 landscape (pt)
  const fontBytes = await Deno.readFile(new URL("./fonts/Sarabun-Regular.ttf", import.meta.url));
  const th = await doc.embedFont(fontBytes, { subset: false }); // subset:false เพื่อ determinism

  if (tpl.background_url) {
    const bg = await (await fetch(tpl.background_url)).arrayBuffer();
    const img = await doc.embedPng(bg); // หรือ embedJpg ตาม MIME
    page.drawImage(img, { x: 0, y: 0, width: 842, height: 595 });
  }
  for (const el of tpl.layout.fields) {  // { key, x, y, size, align }
    const text = (f as Record<string, string>)[el.key] ?? "";
    page.drawText(text, { x: el.x, y: el.y, size: el.size, font: th, color: rgb(0.1, 0.1, 0.1) });
  }
  const qrDataUrl = await QRCode.toDataURL(`${Deno.env.get("APP_URL")}/verify/${certId}`, { margin: 0 });
  const qr = await doc.embedPng(qrDataUrl);
  page.drawImage(qr, { x: tpl.layout.qr.x, y: tpl.layout.qr.y, width: 90, height: 90 });

  return await doc.save({ useObjectStreams: false }); // ปิด object streams เพื่อ byte-stable
}
```
ทดสอบ determinism (บังคับใน Phase 3): render 2 ครั้งด้วย input เดียวกัน → `sha256Hex` ต้องเท่ากัน

### 15.6 ตรวจ reauthentication ใน Edge Function

```ts
// ก่อน issue/revoke/approve/delete: client ต้อง verifyOtp(type:'reauthentication') มาแล้ว ≤ 5 นาที
const { data: au } = await admin.auth.admin.getUserById(user.id);
const t = (au.user as any)?.reauthentication_confirmed_at ?? au.user?.updated_at;
if (!t || Date.now() - new Date(t).getTime() > 5 * 60_000)
  return json({ error: "reauth_required", code: "REAUTH" }, 428, origin);
```
(ถ้า field นี้ใช้ไม่ได้ในเวอร์ชัน Supabase ที่ติดตั้ง → fallback: เก็บ `reauth_at` ใน ตาราง `profiles` โดยให้ client เรียก Edge Function `confirm-reauth` หลัง verifyOtp สำเร็จ — Claude Code เลือกตามจริงแล้วบันทึกใน DECISIONS.md)

### 15.7 Turnstile verify

```ts
export async function verifyTurnstile(token: string, ip?: string) {
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: Deno.env.get("TURNSTILE_SECRET_KEY"), response: token, remoteip: ip }),
  });
  return (await res.json()).success === true;
}
```

### 15.8 Frontend — `useAuth` + guards (โครง)
> **อัปเดต 2026-10-06 (D-011):** `otpVerified` คำนวณจาก claim `amr` ใน JWT (`features/auth/session.ts`) ไม่ใช้ sessionStorage; ของจริงอยู่ที่ `apps/web/src/features/auth/`

```tsx
// lib/supabase.ts
export const supabase = createClient<Database>(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

// features/auth/useAuth.tsx — Context เดียว ใช้ทั้งแอป
type AuthState = {
  session: Session | null;
  profile: Profile | null;                 // จาก profiles
  memberships: InstitutionMember[];        // active เท่านั้น
  otpVerified: boolean;                    // 2-step login flag (sessionStorage)
  loading: boolean;
};
// onAuthStateChange → โหลด profile+memberships ด้วย TanStack Query, invalidate ตอน SIGNED_OUT

// guards
export function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { profile, loading, otpVerified } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!profile) return <Navigate to="/login" replace />;
  if (needsOtp(profile) && !otpVerified) return <Navigate to="/login/otp" replace />;
  if (!roles.includes(profile.role)) return <Navigate to="/403" replace />;
  return <>{children}</>;
}
export function RequireMemberRole({ roles, children }: { roles: MemberRole[]; children: ReactNode }) {
  const { instId } = useParams();
  const { memberships } = useAuth();
  const m = memberships.find((x) => x.institution_id === instId);
  if (!m || !roles.includes(m.member_role)) return <Navigate to="/403" replace />;
  return <>{children}</>;
}
```

เรียก Edge Function จาก client: `supabase.functions.invoke("issue-certificate", { body: formData })` (supabase-js แนบ JWT ให้อัตโนมัติ; ถ้าส่ง multipart ใช้ fetch ตรงไปที่ `${SUPABASE_URL}/functions/v1/...` พร้อม header Authorization)

### 15.9 CSV format สำหรับ batch issue

```csv
recipient_name,recipient_email,activity_name,description,expires_at
สมชาย ใจดี,somchai@example.com,ค่ายอาสาพัฒนา 2569,ผู้เข้าร่วมกิจกรรม,
สมหญิง เก่งมาก,somying@example.com,ค่ายอาสาพัฒนา 2569,ผู้เข้าร่วมกิจกรรม,2027-12-31
```
Validate ฝั่ง client (papaparse + zod) แสดงตารางพรีวิว + แถวที่ error ก่อนส่ง; ฝั่ง server validate ซ้ำ

### 15.10 GitHub Actions — `.github/workflows/ci.yml` (โครง)

```yaml
name: ci
on: { push: { branches: [main] }, pull_request: {} }
jobs:
  web:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm -C apps/web lint && pnpm -C apps/web typecheck && pnpm -C apps/web test
  contracts:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm -C contracts install --frozen-lockfile
      - run: pnpm -C contracts hardhat compile && pnpm -C contracts hardhat test
```
(e2e Playwright แยก job รันเมื่อ label `e2e` หรือบน main เท่านั้น เพราะช้า)

### 15.11 ฟอนต์ไทย
ดาวน์โหลด Sarabun (Regular + Bold) จาก Google Fonts วางที่ `supabase/functions/render-certificate/fonts/` และใช้ใน UI ด้วย (`@fontsource/sarabun`) เพื่อให้พรีวิวบนเว็บตรงกับ PDF

### 15.12 Wallet Provider Abstraction (โหมดฟรี + เสียเงิน ตามหัวข้อ 2.5)

**Migration `0003_wallet_providers.sql`**
```sql
create type wallet_provider as enum ('local_aes','local_kms','waas_web3auth');
alter table wallets
  add column provider wallet_provider not null default 'local_aes',
  add column external_ref text;            -- id ฝั่ง WaaS (ถ้ามี)
insert into system_config(key,value) values ('wallet_provider','"local_aes"')
  on conflict (key) do nothing;
```

**`_shared/wallets/provider.ts` — interface กลาง**
```ts
export interface WalletProvider {
  readonly name: "local_aes" | "local_kms" | "waas_web3auth";
  create(userId: string): Promise<{ address: string; encryptedKey?: string; externalRef?: string }>;
  /** คืน ethers.Signer สำหรับ wallet นี้ (ใช้เมื่อโมเดลให้ issuer เซ็นเอง; โหมด custodial ปกติใช้ system signer) */
  getSigner(row: WalletRow): Promise<import("npm:ethers@6").Signer>;
}

import { LocalAesProvider } from "./localAes.ts";
import { LocalKmsProvider } from "./localKms.ts";
import { WaasProvider } from "./waas.ts";

export function getProvider(name?: string): WalletProvider {
  switch (name ?? Deno.env.get("WALLET_PROVIDER") ?? "local_aes") {
    case "local_kms": return new LocalKmsProvider();
    case "waas_web3auth": return new WaasProvider();
    default: return new LocalAesProvider();
  }
}
// การใช้ใน create-wallet:
//   const p = getProvider((await getConfig("wallet_provider")) as string);
//   const w = await p.create(user.id);
//   insert wallets { user_id, address: w.address, encrypted_private_key: w.encryptedKey ?? "", provider: p.name, external_ref: w.externalRef }
// การอ่าน signer ของ wallet เดิม: getProvider(row.provider).getSigner(row)  ← ใช้ provider ของแถวนั้นเสมอ ไม่ใช่ค่า config ปัจจุบัน
```

**`localAes.ts` (ฟรี — default)**
```ts
import { ethers } from "npm:ethers@6";
import { encryptPK, decryptPK } from "../crypto.ts";
export class LocalAesProvider implements WalletProvider {
  name = "local_aes" as const;
  async create() {
    const w = ethers.Wallet.createRandom();
    return { address: w.address, encryptedKey: await encryptPK(w.privateKey) };
  }
  async getSigner(row: WalletRow) {
    return new ethers.Wallet(await decryptPK(row.encrypted_private_key), provider);
  }
}
```

**`localKms.ts` (AWS KMS — envelope encryption)**
```ts
// pnpm ฝั่ง functions ไม่มี — ใช้ npm: specifier ได้เลย
import { KMSClient, EncryptCommand, DecryptCommand } from "npm:@aws-sdk/client-kms@3";
const kms = new KMSClient({ region: Deno.env.get("AWS_REGION"),
  credentials: { accessKeyId: Deno.env.get("AWS_ACCESS_KEY_ID")!, secretAccessKey: Deno.env.get("AWS_SECRET_ACCESS_KEY")! } });

export class LocalKmsProvider implements WalletProvider {
  name = "local_kms" as const;
  async create() {
    const w = ethers.Wallet.createRandom();
    const out = await kms.send(new EncryptCommand({
      KeyId: Deno.env.get("KMS_KEY_ID"), Plaintext: new TextEncoder().encode(w.privateKey) }));
    return { address: w.address, encryptedKey: btoa(String.fromCharCode(...out.CiphertextBlob!)) };
  }
  async getSigner(row: WalletRow) {
    const blob = Uint8Array.from(atob(row.encrypted_private_key), (c) => c.charCodeAt(0));
    const out = await kms.send(new DecryptCommand({ CiphertextBlob: blob }));
    return new ethers.Wallet(new TextDecoder().decode(out.Plaintext!), provider);
  }
}
// เตรียมฝั่ง AWS (เอกสารละเอียดใน docs/setup-kms.md ที่ Claude Code จะเขียนให้ตอนทำ):
// 1) สร้าง KMS symmetric key → จด KeyId  2) IAM user สิทธิ์ kms:Encrypt/Decrypt เฉพาะ key นี้
// 3) supabase secrets set AWS_REGION AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY KMS_KEY_ID
```

**`waas.ts` (Web3Auth/Privy — stub พร้อมโครง)**
```ts
export class WaasProvider implements WalletProvider {
  name = "waas_web3auth" as const;
  async create(userId: string) {
    // แนวทาง Web3Auth (Single Factor Auth / Core Kit ฝั่ง server):
    // 1) แลก JWT ของผู้ใช้ (Supabase) เป็น key share ผ่าน Web3Auth verifier ที่ตั้งค่า custom JWT
    // 2) ได้ address กลับมา — key จริงแบ่งเก็บแบบ MPC ฝั่ง Web3Auth network + device share
    // 3) เก็บเฉพาะ { address, externalRef: verifierId }
    throw new Error("waas_not_configured: สมัคร Web3Auth แล้วทำตาม docs/setup-waas.md");
  }
  async getSigner() {
    // โหมด WaaS ใช้กับสถาปัตยกรรม issuer-เซ็นเอง/AA เท่านั้น
    // โหมด custodial ปัจจุบันไม่ต้องใช้ signer ของผู้ใช้ (system wallet เซ็นแทน)
    throw new Error("waas_signer_not_available_in_custodial_mode");
  }
}
```

**`migrate-wallet` (Edge Function, super_admin + reauth)**
Input: `{ user_id, to: 'local_kms' }` → getSigner ด้วย provider เดิม → export pk → encrypt ด้วย provider ใหม่ → update row (provider, encrypted_private_key) ใน transaction → audit; ทำได้เฉพาะ local_aes → local_kms (WaaS ย้ายไม่ได้เพราะ key ไม่ได้อยู่กับเรา — ต้องสร้างใหม่)

**ชุดทดสอบ `scripts/test-wallet-provider.ts`** — รันกับ provider ที่ config อยู่:
create → address ตรง regex `^0x[0-9a-fA-F]{40}$` → sign message "test" → `ethers.verifyMessage` คืน address เดิม → (local เท่านั้น) decrypt ได้ pk ที่ derive เป็น address เดียวกัน

### 15.13 `upload-file` + Scan Provider (ตามหัวข้อ 12.13)

**Migration `0004_scanning.sql`**
```sql
create type scan_status as enum ('clean','rejected');
alter table portfolio_items  add column scan_status scan_status, add column scan_provider text, add column scanned_at timestamptz;
alter table certificates     add column scan_status scan_status, add column scan_provider text, add column scanned_at timestamptz;
alter table institution_docs add column scan_status scan_status, add column scan_provider text, add column scanned_at timestamptz;
create table upload_rejections (
  id bigserial primary key,
  user_id uuid, context text, filename text, size_bytes bigint,
  reason text not null, magic_hex text,      -- 16 bytes แรกเป็น hex (ไม่เก็บตัวไฟล์)
  created_at timestamptz default now()
);
alter table upload_rejections enable row level security;
create policy "staff read" on upload_rejections for select using (is_platform_staff());
```

**`_shared/scan/index.ts`**
```ts
export type ScanResult = { ok: true } | { ok: false; reason: string };
const MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  pdf:  (b) => b[0]===0x25 && b[1]===0x50 && b[2]===0x44 && b[3]===0x46,      // %PDF
  png:  (b) => b[0]===0x89 && b[1]===0x50 && b[2]===0x4E && b[3]===0x47,
  jpg:  (b) => b[0]===0xFF && b[1]===0xD8 && b[2]===0xFF,
  webp: (b) => b[8]===0x57 && b[9]===0x45 && b[10]===0x42 && b[11]===0x50,   // WEBP
};
const PDF_FORBIDDEN = [/\/JavaScript/, /\/JS\b/, /\/OpenAction/, /\/AA\b/, /\/Launch/, /\/EmbeddedFile/, /\/RichMedia/, /\/XFA/];

export async function scanFile(bytes: Uint8Array, ext: string, allow: string[]): Promise<ScanResult> {
  if (!allow.includes(ext)) return { ok:false, reason:"file_type_not_allowed" };
  if (bytes.length > 10*1024*1024) return { ok:false, reason:"file_too_large" };
  if (!MAGIC[ext]?.(bytes)) return { ok:false, reason:"magic_bytes_mismatch" };

  if (ext === "pdf") {
    // ตรวจ raw ก่อน (เร็ว) แล้วค่อย parse ยืนยันโครงสร้าง
    const head = new TextDecoder("latin1").decode(bytes);
    for (const rx of PDF_FORBIDDEN) if (rx.test(head)) return { ok:false, reason:"pdf_active_content" };
    try { const { PDFDocument } = await import("npm:pdf-lib@1.17.1");
          await PDFDocument.load(bytes, { ignoreEncryption:false }); }
    catch { return { ok:false, reason:"pdf_malformed_or_encrypted" }; }
  }
  if (["png","jpg","webp"].includes(ext)) {
    try { // decode + re-encode = strip payload/metadata (ใช้ imagescript บน Deno)
      const { decode } = await import("npm:imagescript@1.3.0");
      const img = await decode(bytes);
      (globalThis as any).__reencoded = await (img as any).encode(); // เก็บไว้ให้ caller ใช้แทนไฟล์เดิม
    } catch { return { ok:false, reason:"image_malformed" }; }
  }
  // ชั้น AV เสริมตาม provider
  const provider = Deno.env.get("SCAN_PROVIDER") ?? "basic";
  if (provider === "clamav") {
    const res = await fetch(`${Deno.env.get("CLAMAV_URL")}/scan`, { method:"POST", body: bytes });
    const j = await res.json();                       // { infected: boolean, viruses: [] }
    if (j.infected) return { ok:false, reason:`malware_detected:${j.viruses?.[0] ?? ""}` };
  } else if (provider === "cloudmersive") {
    const fd = new FormData(); fd.append("inputFile", new Blob([bytes]));
    const res = await fetch("https://api.cloudmersive.com/virus/scan/file",
      { method:"POST", headers:{ Apikey: Deno.env.get("CLOUDMERSIVE_KEY")! }, body: fd });
    const j = await res.json();                       // { CleanResult: boolean }
    if (!j.CleanResult) return { ok:false, reason:"malware_detected" };
  }
  return { ok:true };
}
```

**`upload-file` (Edge Function)** — ทุกการอัปโหลดของ client มาที่นี่
```
Input (multipart): file, context ('portfolio'|'institution_doc'|'template_bg'|'avatar'|'logo'), meta?
Flow: auth → ตรวจสิทธิ์ตาม context → scanFile()
  → fail: insert upload_rejections + audit → 422 { error:'scan_failed', reason }
  → pass: ใช้ bytes ที่ re-encode แล้ว (ถ้าเป็นรูป) → เขียน Storage (service role) → insert แถว DB พร้อม scan_status='clean' → คืน { file_url }
issue-certificate (upload mode) เรียก scanFile() เองก่อน hash — ❗ hash คำนวณจาก bytes หลัง re-encode (ไฟล์ที่เก็บจริง) เสมอ
```

Storage policies (แก้ใน migration): ปิด client insert ทุก bucket ยกเว้น `avatars`/`logos` (ถ้าเลือกให้ผ่าน upload-file ด้วยก็ปิดหมด — แนะนำปิดหมดเพื่อความสม่ำเสมอ)

env เพิ่ม: `SCAN_PROVIDER=basic` | `CLAMAV_URL=` | `CLOUDMERSIVE_KEY=`

ทดสอบ (`scripts/test-scan.ts`): ไฟล์ปกติผ่าน / .exe เปลี่ยนนามสกุล → magic mismatch / PDF ฝัง `/OpenAction` (สร้างด้วย script) → pdf_active_content / รูปแนบ payload ท้ายไฟล์ → ผ่านแต่ payload หายหลัง re-encode (เทียบ hash) / EICAR test file → โหมด clamav ต้องเจอ

### 15.14 แคตตาล็อกข้อความ `src/lib/messages.ts` (ตามมาตรฐาน 8.1)

```ts
type Msg = { title: string; detail: string; action?: string };
export const MESSAGES: Record<string, Msg> = {
  // upload / scan
  file_too_large:        { title: "ไฟล์ใหญ่เกินไป", detail: "ไฟล์ต้องมีขนาดไม่เกิน 10 MB", action: "ลดขนาดไฟล์หรือเลือกไฟล์อื่น แล้วลองอีกครั้ง" },
  file_type_not_allowed: { title: "ชนิดไฟล์นี้ไม่รองรับ", detail: "รองรับเฉพาะไฟล์ PDF และรูปภาพ (PNG, JPG)", action: "แปลงไฟล์เป็นชนิดที่รองรับก่อนอัปโหลด" },
  magic_bytes_mismatch:  { title: "ไฟล์ไม่ตรงกับชนิดที่ระบุ", detail: "เนื้อหาภายในไฟล์ไม่ใช่ชนิดเดียวกับนามสกุลไฟล์ จึงไม่ปลอดภัยที่จะรับไว้", action: "บันทึกไฟล์ใหม่จากโปรแกรมต้นทาง แล้วอัปโหลดอีกครั้ง" },
  pdf_active_content:    { title: "ไฟล์ PDF มีสคริปต์ฝังอยู่", detail: "เพื่อความปลอดภัย ระบบไม่รับไฟล์ PDF ที่มีสคริปต์หรือไฟล์แนบภายใน", action: "สั่งพิมพ์เอกสารเป็น PDF ใหม่ (Print to PDF) แล้วอัปโหลดไฟล์ที่ได้" },
  image_malformed:       { title: "ไฟล์รูปเสียหาย", detail: "ระบบเปิดรูปนี้ไม่ได้ อาจเกิดจากไฟล์ไม่สมบูรณ์", action: "บันทึกรูปใหม่อีกครั้งแล้วลองอัปโหลด" },
  malware_detected:      { title: "พบไฟล์ที่อาจเป็นอันตราย", detail: "ระบบตรวจพบความเสี่ยงในไฟล์นี้ จึงยกเลิกการอัปโหลดและไม่ได้บันทึกไฟล์ไว้", action: "สแกนไวรัสเครื่องของคุณ และใช้ไฟล์จากแหล่งที่เชื่อถือได้" },
  quota_exceeded:        { title: "พื้นที่เก็บไฟล์เต็ม", detail: "คุณใช้พื้นที่ครบ 500 MB แล้ว", action: "ลบไฟล์เก่าที่ไม่ใช้ แล้วลองอีกครั้ง" },
  // issue / chain
  issuer_not_approved:   { title: "สถาบันยังไม่พร้อมออกเกียรติบัตร", detail: "บัญชีสถาบันยังไม่ผ่านการอนุมัติ หรือถูกระงับอยู่", action: "ตรวจสอบสถานะได้ที่หน้า \"ข้อมูลสถาบัน\"" },
  duplicate_document:    { title: "เอกสารนี้ถูกออกไปแล้ว", detail: "มีเกียรติบัตรที่เนื้อหาตรงกันทุกประการอยู่ในระบบแล้ว", action: "ตรวจสอบรายการที่เคยออก หรือแก้ไขเนื้อหาให้ต่างจากเดิม" },
  chain_tx_failed:       { title: "บันทึกลงบล็อกเชนไม่สำเร็จ", detail: "เกิดปัญหาชั่วคราวระหว่างบันทึกข้อมูล ระบบจะลองให้ใหม่อัตโนมัติภายในไม่กี่นาที", action: "ดูสถานะได้ที่รายการเอกสาร ไม่ต้องออกใบซ้ำ" },
  reauth_required:       { title: "กรุณายืนยันตัวตนอีกครั้ง", detail: "การทำรายการสำคัญต้องยืนยันด้วยรหัสที่ส่งไปยังอีเมลของคุณ", action: "กดปุ่มด้านล่างเพื่อรับรหัสยืนยัน" },
  // auth
  otp_invalid:           { title: "รหัสยืนยันไม่ถูกต้อง", detail: "รหัส 6 หลักที่กรอกไม่ตรงหรือหมดอายุแล้ว", action: "ตรวจสอบอีเมลล่าสุด หรือกด \"ส่งรหัสอีกครั้ง\"" },
  rate_limited:          { title: "ทำรายการถี่เกินไป", detail: "เพื่อความปลอดภัย ระบบพักการทำรายการชั่วคราว", action: "รอประมาณ 15 นาทีแล้วลองใหม่" },
  // generic
  network_error:         { title: "เชื่อมต่อไม่สำเร็จ", detail: "อินเทอร์เน็ตอาจขัดข้องชั่วคราว", action: "ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง" },
};
export function msgOf(code?: string): Msg {
  return MESSAGES[code ?? ""] ?? { title: "เกิดข้อผิดพลาด",
    detail: `กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ (รหัส: ${code ?? "unknown"})` };
}
```
(รายการนี้เป็นชุดเริ่มต้น — Claude Code เพิ่ม code ให้ครบทุก error ที่ Edge Functions ตอบจริง และ lint script ตรวจว่า code ใน functions มีใน MESSAGES ครบ)

**Component กลาง:** `<ResultDialog result={...} />` (modal ✅/❌ ตาม 8.1), `<ProgressModal steps={[...]} />` (ออกใบ/batch), toast ใช้ shadcn `useToast` ผ่าน helper `notifyResult(res)` ตัวเดียวทั้งแอป — ห้าม component ไหนประกอบข้อความ error เอง

### 15.15 `export-report` (Edge Function — ตามหัวข้อ 12.14)

```
Input: { category: 'audit'|'login'|'chain'|'certificates'|'jobs'|'rejections'|'notifications'|'summary',
         format: 'csv'|'xlsx'|'pdf', filters: { from, to, institution_id?, user_id?, status?, q? } }
Flow: auth (staff) → validate ช่วงเวลา → นับแถว (เกิน 100k → 422 export_too_large)
  → ≤5,000 แถว: สร้างไฟล์ทันที ตอบ { url }   |   >5,000: ตอบ { job: true } + waitUntil สร้างต่อ → notify เมื่อเสร็จ
  → เก็บไฟล์ bucket `exports` (private) → signed URL 24 ชม. → audit_logs
```

```ts
// CSV — ต้องมี BOM ให้ Excel อ่านไทยถูก
const BOM = "\uFEFF";
const csv = BOM + [headers.join(","), ...rows.map(r => r.map(esc).join(","))].join("\r\n");
const esc = (v: unknown) => { const t = String(v ?? ""); 
  const safe = /^[=+\-@]/.test(t) ? "'" + t : t;                     // กัน CSV injection
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"','""') + '"' : safe; };

// XLSX — ใช้ SheetJS บน Deno
import * as XLSX from "npm:xlsx@0.18.5";
const ws = XLSX.utils.aoa_to_sheet([thaiHeaders, ...rows]);
ws["!cols"] = thaiHeaders.map((h,i) => ({ wch: Math.max(h.length*2, ...rows.map(r => String(r[i]??"").length)) }));
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Report");
const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });

// PDF — ใช้ renderer เดียวกับใบรับรอง (pdf-lib + ฟอนต์ Sarabun ที่มีอยู่แล้ว)
// _shared/reportPdf.ts: หัวรายงาน (โลโก้/ชื่อ/ช่วงเวลา/ผู้ export/สร้างเมื่อ) → วาดตารางแบ่งหน้าอัตโนมัติ (~35 แถว/หน้า A4 แนวนอน) → เลขหน้า "หน้า x/y"
// tab summary: หน้าแรกเป็นการ์ดตัวเลข + กราฟแท่ง (วาด rect ด้วย pdf-lib ตามสัดส่วน) แล้วต่อด้วยตารางรายเดือน
```

Frontend: หน้า `/admin/logs` — tabs ตาม 12.14, ตารางใช้ component `<DataTable>` เดียวกันทุก tab (config คอลัมน์+filter ต่อหมวด), ปุ่ม Export เปิด modal เลือกรูปแบบ+ขอบเขต → เรียก service → ไฟล์เล็กดาวน์โหลดทันที / ไฟล์ใหญ่ toast "กำลังสร้างรายงาน จะแจ้งเตือนเมื่อพร้อม"; เพิ่ม bucket `exports` (private, service เขียน, เจ้าของอ่านผ่าน signed URL) + cron `cleanup` ลบไฟล์ export เกิน 7 วัน

### 15.16 `<Wizard>` component กลาง (ตามมาตรฐาน 8.2)

```tsx
// components/wizard/Wizard.tsx — ใช้ตัวเดียวทุก flow
type Step = { id: string; title: string; description?: string;
  render: (ctx: WizardCtx) => ReactNode;
  validate?: (data: any) => Promise<true | string>; };   // string = error message code

export function Wizard({ steps, storageKey, onFinish }: {
  steps: Step[]; storageKey?: string;                    // ใส่ = autosave sessionStorage
  onFinish: (data: any) => Promise<void>; }) { /* ... */ }
// ctx ให้: data, setData, next(), back(), goTo(i เฉพาะขั้นที่เคยผ่าน), submitting
// แถบ progress: desktop = ชื่อขั้น+เลข, mobile = จุด; ขั้นผ่านแล้วคลิกย้อนได้
// next(): รอ validate ของขั้นปัจจุบัน → fail แสดงข้อความจาก messages.ts ใต้ฟอร์ม
// autosave: debounce 500ms → sessionStorage[storageKey]; mount แล้วถามกู้ร่าง ("มีข้อมูลที่กรอกค้างไว้ ต้องการทำต่อไหม")
```

การใช้: แต่ละ flow ประกาศ `steps` ของตัวเอง (เช่น `features/auth/registerSteps.tsx`) แล้ว render `<Wizard steps={registerSteps} storageKey="register-draft" onFinish={...} />` — ห้าม copy โครง wizard ไปแก้เฉพาะหน้า, แก้พฤติกรรมกลางให้แก้ที่ component เดียว
Draft ฝั่ง DB (issue/batch/template): ตาราง `drafts (user_id, kind, data jsonb, updated_at)` RLS เจ้าของเท่านั้น — cron `cleanup` ลบร่างเกิน 30 วัน (เพิ่มใน migration 0004)
