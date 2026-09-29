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

## การเบี่ยงจากแผน (Deviation Log)

| วันที่ | แผนเดิมว่า | ทำจริงว่า | เพราะอะไร | อัปเดต PROJECT_PLAN แล้ว? |
|---|---|---|---|---|
| 2026-09-30 | Backend = Supabase Edge Functions (Deno) | Node.js API บน Vercel (`apps/api`) | D-001 | ✅ ตารางแปลงคำ + ส่วนภาพรวม (Phase 0 Task 2); โค้ด §15 แปลงใน Phase 3 |
| 2026-09-30 | route อยู่ `apps/api/src/routes/` (spec §4) | entry อยู่ `apps/api/api/*.ts`, logic อยู่ `src/` | Vercel บังคับโฟลเดอร์ `api/` | ✅ |
| 2026-09-30 | Tailwind v3 + shadcn init ใน Phase 0 (§15.1) | Tailwind v4 (`@tailwindcss/vite`); shadcn init ใน Phase 5 | v4 เป็นเวอร์ชันปัจจุบัน; ยังไม่มี component | ✅ |
| 2026-09-30 | โครงร่าง: Node.js + MySQL, บทที่ 2 มี MongoDB | Node.js + PostgreSQL (Supabase) | D-001, D-002 | แก้เล่มใน Phase 10 (THESIS_MAP) |