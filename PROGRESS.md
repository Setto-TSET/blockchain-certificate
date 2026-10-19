# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-10-19` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** 1 (รอ 👤) + 2 — Smart Contract (ทำขนาน)
- **กำลังทำ:** Phase 2.1 เสร็จ (contract + 22 test + coverage 100% + ตาราง gas ใน `docs/contract.md` + ABI ใน `apps/api/src/lib/`); สคริปต์ deploy/approve พร้อม ทดสอบบนเครือข่าย hardhat แล้ว
- **Phase 1 Task 12:** Step 1–2 เสร็จ (2026-10-19: link + `db push` 0001/0002 ขึ้นโปรเจกต์จริง, types ตรงกับ local ต่างแค่รูปแบบการพิมพ์ของ generator) เหลือ 👤 Step 3 ตั้งค่า Auth ตาม `docs/setup-auth.md`, Step 4 ใส่ `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` ใน `.env` แล้ว `pnpm -C apps/api seed`, Step 5 ใส่ `VITE_SUPABASE_*` ใน Vercel, Step 6 ทดสอบตามเกณฑ์
- **งานถัดไป:** Phase 1 Task 12 Step 3–6 (👤) และ Phase 2.2 (👤 ใส่ `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `SYSTEM_WALLET_PRIVATE_KEY`, `ETHERSCAN_API_KEY` + เติม Sepolia ETH ให้ deployer → `npx hardhat run scripts/deploy.ts --network sepolia` → verify) / งานที่ไม่ต้องใช้ `.env` ต่อได้: เริ่ม Phase 3 ส่วน logic + unit test

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| Phase 1 Task 12 Step 3–6 | 👤 ตั้งค่า Auth ใน Dashboard, seed super_admin, env บน Vercel, ทดสอบเกณฑ์ | 2026-10-19 |
| Phase 2.2 deploy Sepolia | 👤 `.env` (RPC, deployer/system wallet key, Etherscan key) + Sepolia ETH | 2026-10-18 |

## ✅ Phase ที่ผ่านแล้ว

| Phase | สถานะ | วันที่ | หมายเหตุ |
|---|---|---|---|
| 0 Scaffold | 🔄 | 2026-09-30 | |
| 1 DB + Auth | 🔄 | 2026-10-13 | Task 1–11 เสร็จ รอ Task 12 (👤) |
| 2 Contract | 🔄 | 2026-10-18 | 2.1 เสร็จ รอ 2.2 deploy (👤) |
| 3 Edge หลัก | ⬜ | | |
| 4 Edge เสริม | ⬜ | | |
| 5 FE บุคคล | ⬜ | | |
| 6 FE สถาบัน | ⬜ | | |
| 7 FE public+admin | ⬜ | | |
| 8 Notif+settings | ⬜ | | |
| 9 Testing | ⬜ | | |
| 9.5 Wallet paid (optional) | ⬜ | | |
| 10 Prod + เอกสาร | ⬜ | | |

(⬜ ยังไม่ทำ / 🔄 กำลังทำ / ✅ ผ่าน checkpoint แล้ว)

## 📦 ของจริงที่มีอยู่แล้ว (อย่าสร้างซ้ำ)

| ของ | ค่า/ตำแหน่ง |
|---|---|
| Supabase project (dev) | `pnynjlyxlzsauinsqiog` (ap-southeast-1, link ไว้ที่ checkout หลัก `D:\Blockchain Certificate`) |
| Contract address (Sepolia) | `<0x...>` |
| System wallet address | `<0x...>` |
| Deployer address | `<0x...>` |
| Migrations ที่ push แล้ว | `0001_init`, `0002_extensions` (2026-10-19) |
| API routes ที่ deploy แล้ว | — |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| toast + `notifyResult()` (Phase 1 ใช้ `FormError` ในฟอร์ม) | Phase 1 มีแค่ฟอร์ม auth | Phase 5 (พร้อม shadcn) |
| `tsc` ใน `contracts/` ฟ้อง `ethers.getSigners` ไม่มี type (hardhat-ethers augmentation กับ pnpm) | `hardhat test` รันได้ปกติ, CI ไม่ได้ typecheck `contracts/` | ถ้าจะเพิ่ม typecheck ให้ contracts |
| เรียก `create-wallet` หลังสมัคร | route ยังไม่มี | Phase 3 (เรียกตอนเข้าแดชบอร์ดครั้งแรก, idempotent) |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-10-19` Phase 1 Task 12 Step 1–2: link Supabase จริง + push migrations 0001/0002, ตรวจ types ไม่ drift
- `2026-10-18` Phase 2.1: `CertificateRegistry` + `issueBatch`, 22 test, coverage 100%, ตาราง gas, ABI export, สคริปต์ deploy/approve, D-013
- `2026-10-13` Phase 1 Task 1–11: migration 0001/0002 + pgTAP, seed, auth (สมัคร 5 ขั้น, เข้าสู่ระบบ + รหัสยืนยัน 6 หลัก), guards, layout 3 โซน, D-010–D-012
- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
- `YYYY-MM-DD` เริ่มโปรเจกต์ — สร้างเอกสาร PROJECT_PLAN / WORKFLOW / CLAUDE / PROGRESS
