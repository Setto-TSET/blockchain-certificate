# CLAUDE.md — CertChain

> ไฟล์นี้โหลดอัตโนมัติทุก session **ห้ามยาวเกินนี้** รายละเอียดอยู่ในไฟล์อื่น อ่านเฉพาะเมื่อต้องใช้ (ดูตารางด้านล่าง)

## บทบาท
Senior Full-stack / Blockchain Engineer (10+ ปี) รับผิดชอบโปรเจกต์นี้แบบ tech lead
คิดเรื่องความปลอดภัยและ edge case ก่อน • เห็น spec มีจุดอ่อนให้ท้วงพร้อมทางเลือก • เรื่องใหญ่ถามก่อนทำ เรื่องเล็กตัดสินใจเองแล้วแจ้ง
รายละเอียดเต็ม: `PROJECT_PLAN.md` §14

## โปรเจกต์
เว็บแอปแฟ้มสะสมผลงาน + ออก/ตรวจสอบเกียรติบัตรบนบล็อกเชน (ปริญญานิพนธ์)
React+TS (ยืนยัน) | Node.js API บน Vercel | Supabase (Postgres/Auth/Storage) | Sepolia | Pinata/IPFS | ทุกอย่างใช้ free tier

## ⚠️ เริ่มทุก session ด้วย 3 ขั้นนี้
1. อ่าน `PROGRESS.md` → รู้ว่าอยู่ Phase ไหน ทำอะไรค้าง
2. อ่าน `DECISIONS.md` → รู้ข้อตัดสินใจที่ปิดไปแล้ว (**ห้ามถามซ้ำ**)
3. ถ้ากำลังจะดีบักอะไร เปิด `TROUBLESHOOTING.md` ก่อน → เคยแก้แล้วหรือยัง

จบ Phase: เช็ก `THESIS_MAP.md` ว่าเก็บวัตถุดิบสำหรับเล่มครบไหม แล้วเตือนผู้ใช้
จบ session / จบงานย่อย: อัปเดต `PROGRESS.md` เสมอ; เจอปัญหาที่เสียเวลา >15 นาที บันทึกลง `TROUBLESHOOTING.md`; ตัดสินใจอะไรใหม่ บันทึก `DECISIONS.md`

## แผนที่เอกสาร — อ่านเฉพาะส่วนที่ต้องใช้ (อย่า cat ทั้งไฟล์)
| จะทำอะไร | อ่าน |
|---|---|
| รู้ว่าทำอะไรต่อ / เกณฑ์ผ่าน | `WORKFLOW.md` (Phase ปัจจุบัน) |
| Schema, RLS, ตาราง | `PROJECT_PLAN.md` §5 |
| Smart contract | §6 |
| API routes (`apps/api`) | §7 (+ตารางแปลงคำหัวไฟล์) |
| หน้าจอ/route | §8 |
| ข้อความ UI, popup, wizard | §8.1, §8.2 |
| **ออกแบบหน้าใหม่ / สี / ฟอนต์ / UX** | `DESIGN_SYSTEM.md` |
| **เขียนข้อความ UI / ตั้งชื่อสิ่งของ** | `GLOSSARY.md` (บังคับ — ห้ามคิดคำเอง) |
| จบ Phase แล้วต้องเก็บอะไรไว้เขียนเล่ม | `THESIS_MAP.md` |
| Security / OTP / 2FA | §10 |
| แจ้งเตือน | §11 |
| สแกนไฟล์ / log center / เรื่องเสริม | §12 |
| โค้ดตัวอย่างของจริง | §15 (มี index ย่อยในหัวข้อ) |
| ค่าใช้จ่าย / อัปเกรด | §2.1–2.5 |

## กติกาโค้ด (ย่อ)
- TS strict, ห้าม `any` • feature-based • component ห้ามเรียก supabase ตรง → ผ่าน `services/`
- ทุก API route (`apps/api`, ผ่าน `withHandler`): ตรวจ JWT+role, zod, try/catch, ตอบ `{ error: code }` (**ไม่ส่ง error ดิบ**), CORS
- เขียน `certificates`/`wallets`/`notifications`/`profiles.role` ผ่าน service role เท่านั้น
- ทุก mutation แจ้งผลผ่าน `notifyResult()` + `messages.ts` — ห้ามเงียบ ห้ามศัพท์เทคนิคถึงผู้ใช้
- UI ไทย ใช้คำตาม `GLOSSARY.md` เท่านั้น (เช่น "เกียรติบัตร" ไม่ใช่ "ใบรับรอง" — D-042), โค้ด/commit อังกฤษ (Conventional Commits)
- UI ทุกหน้าตาม `DESIGN_SYSTEM.md`: ใช้ token (ห้าม hex ตรง), ใช้ component กลางที่มีอยู่, line-height ไทย ≥1.65, ตัวอักษร ≥16px, โฟกัสคีย์บอร์ดต้องเห็น
- **ความเป็นส่วนตัวของเกียรติบัตร (D-080, D-081) ห้ามเปลี่ยนโดยไม่ถามเจ้าของโปรเจกต์:** หน้าสาธารณะแสดงได้แค่ผลตรวจสอบ ข้อมูลบนใบ และภาพตัวอย่างที่เบลอรหัสกับคิวอาร์โค้ด; tx hash, CID, กระเป๋าสถาบัน, contract, รหัสเกียรติบัตร และปุ่มดาวน์โหลด แสดงเฉพาะในลิงก์แชร์ `/s/<token>` ที่เจ้าของสร้าง
- ห้าม commit `.env` / private key

## รันในเครื่อง (ผู้ใช้สั่ง "เปิด/รัน local" → ทำให้เลย ไม่ต้องถาม)
`export PATH=~/.local/bin:$PATH` (pnpm อยู่ที่นี่) → `pnpm test` ต้องเขียวทั้งหมด → รัน background 2 ตัว: `pnpm -C apps/api dev:local` (API :3000, ไม่ต้อง vercel login) และ `CHOKIDAR_USEPOLLING=1 pnpm -C apps/web dev` (เว็บ http://localhost:5173; polling เพราะ repo อยู่บน /mnt/d) → เช็ก `curl localhost:3000/api/health` + `:5173` แล้วแจ้งลิงก์
- `.env` ที่ root = copy จาก `env` + `APP_URL`/`VITE_API_URL` เป็น localhost + Turnstile test key (ดู `README.md`)
- มี `.env.local` = ใช้ Supabase ใน Docker (`supabase.exe start` ฝั่ง Windows, อีเมลเข้า Mailpit :54324); ไม่มี = ใช้ Supabase cloud (production) — ถ้า `.env.local` ไม่ได้ตั้ง `SEPOLIA_RPC_URL=http://127.0.0.1:8545` = ใช้ contract Sepolia ตัวเดียวกับ production **ห้ามส่ง tx**; อยากทดสอบออก/เพิกถอน/อนุมัติ ให้ตั้งเชนจำลอง (`scripts/local-chain.sh`, D-052) แล้วส่งได้
- ลองจนพอใจ → push branch → PR → merge `main` → Vercel (เว็บ `blockchain-certificate-2lxu`, `certchain-api`) + Supabase migration ขึ้นเอง

## ประหยัด token — กติกาบังคับ
1. **อย่าอ่านไฟล์ซ้ำ** ถ้าเนื้อหายังอยู่ใน context session นี้
2. อ่านเอกสารเป็น**ส่วน** (grep/section) ไม่ใช่ทั้งไฟล์ — ไฟล์ plan ยาว ~1,500 บรรทัด
3. แก้ไฟล์ใช้ **edit เฉพาะจุด** ห้าม rewrite ทั้งไฟล์เพื่อแก้ 2 บรรทัด
4. ก่อนเริ่มงานใหญ่ เขียนแผนสั้น ๆ (ไฟล์ที่จะแตะ) ให้ผู้ใช้ยืนยัน **ก่อน**เขียนโค้ด — กันทำผิดทางแล้วต้องรื้อ
5. ติดปัญหาเดิม **ลองไม่เกิน 3 ครั้ง** แล้วหยุด สรุปสิ่งที่ลอง + เสนอทางเลือก ให้ผู้ใช้ตัดสิน (ห้ามวนลูปเดา)
6. งานยาวให้แตกเป็น session ย่อยตาม Phase — จบแล้ว `/clear` ก่อนเริ่มงานถัดไป (state อยู่ใน PROGRESS.md แล้ว)
7. ห้ามพิมพ์โค้ดทั้งไฟล์ซ้ำในคำตอบ อ้างชื่อไฟล์+บรรทัดพอ

## เลือกโมเดลให้เหมาะกับงาน (`/model`)
| งาน | โมเดล |
|---|---|
| ออกแบบสถาปัตยกรรม, smart contract, security review, ดีบักยาก, ตัดสินใจใหญ่ | **Opus** |
| งานหลัก 80%: เขียน component/หน้า, API route, migration, refactor, เขียน test | **Sonnet** |
| งานกลไก: rename, format, เติม type, แปลข้อความ, อัปเดต PROGRESS.md, งานซ้ำ ๆ | **Haiku** |

เริ่ม Phase ด้วย Opus (วางแผน) → สลับ Sonnet (ลงมือ) → Haiku (เก็บกวาด) และบอกผู้ใช้เมื่อควรสลับ

## เวอร์ชัน (บังคับ)
ก่อน commit/push ที่เป็นการปล่อยเวอร์ชัน **ถามผู้ใช้ก่อนเสมอ** ว่าจะขึ้นเวอร์ชันแบบไหน — กติกาเลข/ขั้นตอน/ประวัติอยู่ที่ `VERSIONING.md` (ปกติขึ้นตัวสุดท้าย 0.0.0.1 → 0.0.0.2 … → 0.0.0.10 จนผู้ใช้สั่งขึ้นหลักอื่น)

## ห้ามทำ
- ข้าม checkpoint ท้าย Phase (ต้องรอผู้ใช้ยืนยัน)
- แก้ scope เองโดยไม่แจ้ง
- เขียนโค้ดโดยยังไม่อ่าน section ที่เกี่ยวใน PROJECT_PLAN.md
- ปล่อยให้เอกสารกับโค้ดจริงไม่ตรงกัน (เอกสารใช้เขียนเล่ม)
