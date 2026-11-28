# CertChain

เว็บแอปพลิเคชันแฟ้มสะสมผลงานและใบรับรองอิเล็กทรอนิกส์บนบล็อกเชน — ระบบออก จัดเก็บ และตรวจสอบใบรับรองที่ป้องกันการปลอมแปลงด้วย SHA-256 + IPFS + Smart Contract บน Ethereum (Sepolia)

> ปริญญานิพนธ์ระดับปริญญาตรี — สถานะ: อยู่ระหว่างพัฒนา (ดู `PROGRESS.md`)

## ระบบทำอะไร

- **สถาบันการศึกษา** ออกใบรับรองดิจิทัล → ระบบสร้าง PDF ฝัง QR → คำนวณลายนิ้วมือไฟล์ (SHA-256) → เก็บไฟล์บน IPFS → บันทึกหลักฐานลงบล็อกเชน
- **นักเรียน/นักศึกษา** เก็บใบรับรองและผลงานไว้ในแฟ้มสะสมผลงานออนไลน์ แชร์ให้ผู้อื่นดูได้ด้วยลิงก์เดียว
- **ครู/อาจารย์** มีแฟ้มของตัวเอง และออกใบรับรองในนามสถาบันได้เมื่อได้รับสิทธิ์
- **บุคคลทั่วไป/นายจ้าง** ตรวจสอบใบรับรองได้ฟรีโดยไม่ต้องสมัคร — อัปโหลดไฟล์หรือสแกน QR แล้วรู้ผลทันทีว่า ตรวจสอบแล้ว / ถูกเพิกถอน / หมดอายุ / ไม่พบข้อมูล

## เทคโนโลยี

React + TypeScript (Vite) · Node.js API (Vercel Functions) · Supabase (PostgreSQL, Auth, Storage) · Solidity + Hardhat · Ethereum Sepolia · Pinata (IPFS) · Tailwind

ทุกบริการที่ใช้อยู่ในระดับ free tier ถาวร (ดูรายละเอียดและแผนอัปเกรดใน `PROJECT_PLAN.md` §2.1–2.5)

## โครงสร้างโปรเจกต์

```
apps/web/        React + TypeScript
apps/api/        Node.js API (Vercel Functions)
supabase/        migrations + seed
prototype/       UI prototype เดิม (อ้างอิง)
contracts/       Solidity + Hardhat
docs/            เอกสารประกอบเล่ม (diagrams, API, ผลทดสอบ)
scripts/         seed, benchmark, ทดสอบ
```

## เริ่มต้นใช้งาน (สำหรับผู้พัฒนา)

```bash
pnpm install
cp .env.example .env          # กรอกค่าตามคู่มือใน WORKFLOW.md §0.2
pnpm -C apps/web dev          # เปิด http://localhost:5173
pnpm -C apps/api dev          # รัน API ในเครื่อง (vercel dev — ต้อง vercel login)
pnpm -C apps/api dev:local    # รัน API ในเครื่องบน Node ล้วน ไม่ต้อง login (http://localhost:3000)
pnpm -C contracts test
```

ทดสอบในเครื่องก่อน deploy: ตั้ง `.env` ให้ `APP_URL=http://localhost:5173`, `VITE_API_URL=http://localhost:3000`
และใช้ Turnstile test key (`VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`)
⚠️ เครื่อง local ต่อ Supabase + contract Sepolia **ตัวเดียวกับ production** — ข้อมูลที่สร้างตอนทดสอบจะเห็นบนเว็บจริงด้วย

แชร์ให้เครื่องอื่นในวงแลนเดียวกัน: ตั้ง `VITE_SUPABASE_URL`/`SUPABASE_URL`/`VITE_API_URL`/`APP_URL` ใน `.env.local` เป็น IP วงแลนของเครื่อง → รัน `scripts\lan-share.ps1 on` แบบ Administrator (ส่งต่อพอร์ต 5173/3000 เข้า WSL + เปิด firewall เฉพาะวงแลน) → รันเว็บด้วย `--host 0.0.0.0` → เปิด `http://<IP>:5173`; รีสตาร์ทเครื่องแล้วต้องรันสคริปต์ใหม่ (IP ของ WSL เปลี่ยน); ปิดด้วย `scripts\lan-share.ps1 off`

## ทดสอบบล็อกเชนในเครื่อง (เชนจำลอง, D-052)

โหมด Docker (`.env.local`) ห้ามส่งธุรกรรมไป Sepolia จริง — ให้ใช้เชนจำลองแทน:
1. เทอร์มินัลแรก: `LOCAL_CHAIN_ID=11155111 pnpm -C contracts exec hardhat node --hostname 127.0.0.1`
2. `scripts/local-chain.sh` — deploy contract, ตั้ง `.env.local` (RPC/กุญแจทดสอบสาธารณะ/CONTRACT_ADDRESS), ตั้ง nonce, ล้างที่อยู่สถาบันใน DB local
3. รีสตาร์ท API (`pnpm -C apps/api dev:local`) แล้วให้เจ้าหน้าที่กด "ยืนยันสถานะ" สถาบัน → ออก/เพิกถอนเกียรติบัตรได้ไม่จำกัด ไม่เสียเงิน
- เชนจำลองไม่เก็บข้อมูลหลังปิด: เปิดใหม่ต้องทำข้อ 2–3 ซ้ำ; ไฟล์ยังขึ้น Pinata จริง (ใช้ `PINATA_JWT` เดิม)

## Deploy เว็บจริง

- merge เข้า `main` → `.github/workflows/deploy.yml` ยิง Vercel Deploy Hook ของ `certchain-web` และ `certchain-api` (ใช้ได้แม้ผู้ merge ไม่ใช่เจ้าของบัญชี Vercel) — เจ้าของต้องตั้ง secret `VERCEL_DEPLOY_HOOK_WEB` / `VERCEL_DEPLOY_HOOK_API` ครั้งเดียว (D-049)
- migration ใน `supabase/migrations/` ขึ้น Supabase cloud เองผ่าน GitHub integration
- อีเมล auth (รหัส 6 หลัก) + Site URL: `scripts/push-auth-emails.sh` ต้องมี `SUPABASE_ACCESS_TOKEN` ใน `.env`

## ตรวจคุณภาพโค้ดด้วย SonarQube (ในเครื่อง)

- เซิร์ฟเวอร์: container `certchain-sonarqube` (image `sonarqube:community`) ที่ http://localhost:9000 — สั่งเปิดอีกครั้งด้วย `docker start certchain-sonarqube`
- รหัสผู้ดูแลและ token อยู่ใน `.sonar.local` (gitignore แล้ว ห้าม commit)
- สแกน: `bash scripts/sonar-scan.sh` → รัน test พร้อม coverage ทั้ง `apps/web` และ `apps/api` แล้วส่งผลให้ SonarQube และรอ Quality Gate
- ตั้งค่าอยู่ที่ `sonar-project.properties` (ไม่นับไฟล์ที่ generate, สคริปต์ dev และ contracts ไม่นับใน coverage)

