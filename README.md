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

ขั้นตอนติดตั้งแบบละเอียด: `WORKFLOW.md` Phase 0–1

## เอกสารในโปรเจกต์

| ไฟล์ | เนื้อหา |
|---|---|
| `CLAUDE.md` | คู่มือสำหรับ AI assistant (โหลดอัตโนมัติ) |
| `PROJECT_PLAN.md` | สเปคระบบทั้งหมด + โค้ดอ้างอิง |
| `WORKFLOW.md` | ลำดับการพัฒนาทีละ Phase + เกณฑ์ผ่าน |
| `DESIGN_SYSTEM.md` | ทิศทาง UI, design tokens, มาตรฐาน UX |
| `GLOSSARY.md` | คำศัพท์มาตรฐาน ไทย–อังกฤษ (ใช้ให้ตรงกันทั้งโค้ด UI และเล่ม) |
| `THESIS_MAP.md` | ส่วนไหนของระบบไปอยู่บทไหนของเล่ม |
| `PROGRESS.md` · `DECISIONS.md` · `TROUBLESHOOTING.md` | สถานะ · การตัดสินใจ · ปัญหาที่แก้แล้ว |

## ความปลอดภัยโดยสรุป

ยืนยันตัวตนด้วยรหัส 6 หลักทางอีเมล · ยืนยันซ้ำก่อนทำรายการสำคัญ · สแกนมัลแวร์ทุกไฟล์ก่อนเข้าระบบ · Row Level Security ทุกตาราง · กุญแจกระเป๋าเข้ารหัส AES-256-GCM (รองรับอัปเกรดเป็น Cloud KMS/MPC) · ไม่เก็บข้อมูลส่วนบุคคลบนบล็อกเชน (เก็บเฉพาะค่าแฮชที่ไม่ระบุตัวตน)

## ลิขสิทธิ์

© <ชื่อผู้พัฒนา> — สงวนสิทธิ์ทั้งหมด (ยังไม่กำหนด license สาธารณะ)
