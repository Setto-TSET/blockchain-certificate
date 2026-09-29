# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-09-30` โดย: `Claude Opus 5.5`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** 0 — ตัดสินใจ + เตรียมบัญชี + Scaffold
- **กำลังทำ:** Phase 0 ตาม `docs/superpowers/plans/2026-09-30-phase-0-bootstrap.md`
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** ทำ task ถัดไปที่ยังไม่ติ๊กใน plan Phase 0

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| — | — | — |

## ✅ Phase ที่ผ่านแล้ว

| Phase | สถานะ | วันที่ | หมายเหตุ |
|---|---|---|---|
| 0 Scaffold | 🔄 | 2026-09-30 | |
| 1 DB + Auth | ⬜ | | |
| 2 Contract | ⬜ | | |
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
| Supabase project (dev) | `<ref>` |
| Contract address (Sepolia) | `<0x...>` |
| System wallet address | `<0x...>` |
| Deployer address | `<0x...>` |
| Migrations ที่ push แล้ว | — |
| API routes ที่ deploy แล้ว | — |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| — | — | — |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
- `YYYY-MM-DD` เริ่มโปรเจกต์ — สร้างเอกสาร PROJECT_PLAN / WORKFLOW / CLAUDE / PROGRESS
