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
| M0-1 | ย้ายเอกสาร, ตัด prototype deps, DECISIONS/PROGRESS | 2 | | 🅰 | ✅ | |
| M0-2 | เตรียมบัญชี + Sepolia ETH | 2 | | 🅰 | ⬜ | |
| M0-3 | Monorepo + apps/web + contracts + CI | 5 | 🅵 (web) | 🅰 | ✅ | |
| M0-4 | Migrations + RLS + seed super_admin + test | 8 | | 🅰 | ✅ | |
| M0-5 | API contract + packages/shared | 3 | | 🅰 | ✅ | |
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
- `2026-10-13` M0 code done (Tasks 1–8, review clean); รอ Task 9 (บัญชี + cloud push)
- `2026-10-13` วาง spec MVP roadmap + แผน M0; ย้ายเอกสารเข้า `docs/plan/`, prototype → `prototype/`
