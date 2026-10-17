# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-10-16` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** W2 ของ MVP (spec `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md`) — โค้ดเสร็จ: approve-institution, issue-certificate, retry-chain-tx, revoke-certificate, verify-certificate, cron/reconcile-txs, PDF ใบรับรองด้วย pdfkit
- **กำลังทำ:** W3 C3 เสร็จบน branch `claude/w3-c3-login-limit` (แนวทาง A, D-024) — รอ CI job `db` รัน pgTAP 0004 (เครื่องนี้ไม่มี Docker); Turnstile ครบทุกคำขอ auth แล้ว (`lib/captcha`); ถัดไป C1/C2
- **PR ที่เปิดอยู่ (merge ตามลำดับ):** #4 security-hardening-m0, #5 mvp-roadmap → #6 W1 contract + API lib → #7 W2 chain routes (base = W1; เปลี่ยน base เป็น `main` หลัง #6 merge)
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** 👤 A1–A2 (บัญชี) → `supabase db push` → deploy contract บน Sepolia → `init-chain` → ตั้ง pg_cron ตาม `docs/api.md` → `pnpm -C apps/api demo:e2e --allow-remote` แล้วเติมตาราง gas + ลิงก์ Etherscan ใน `docs/contract.md`
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| Phase 1 Task 12 | 👤 ต่อโปรเจกต์ Supabase จริง (ต้องมี `.env` + `supabase link` จาก Phase 0 Task 8) | 2026-10-13 |
| `.env` ที่ root ของ checkout หลัก | 👤 กรอก 16 ค่า (สร้างไฟล์แล้ว, `WALLET_ENC_KEY`/`CRON_SECRET` สุ่มให้แล้ว) | 2026-10-15 |
| PR #4–#7 | 👤 review + merge ตามลำดับ | 2026-10-16 |

## ✅ Phase ที่ผ่านแล้ว

| Phase | สถานะ | วันที่ | หมายเหตุ |
|---|---|---|---|
| 0 Scaffold | 🔄 | 2026-09-30 | |
| 1 DB + Auth | 🔄 | 2026-10-13 | Task 1–11 เสร็จ รอ Task 12 (👤) |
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
| toast + `notifyResult()` (Phase 1 ใช้ `FormError` ในฟอร์ม) | Phase 1 มีแค่ฟอร์ม auth | Phase 5 (พร้อม shadcn) |
| modal reauth (C2) ต้องวาง `<CaptchaWidget />` | ยังไม่มี modal | W3 C2 — ก่อนเปิด CAPTCHA ใน Supabase (ต้องเปิดก่อน prod, D-024) |
| อีเมลแจ้ง login จากอุปกรณ์ใหม่ (§11) | นอก MVP | หลัง MVP (ข้อมูลอยู่ใน `login_events` แล้ว) |
| ยังไม่ซ่อม nonce gap อัตโนมัติ | ใช้สคริปต์มือ `fill-nonce-gap` พอสำหรับ MVP | ถ้า gap เกิดซ้ำ ให้ตรวจจับใน reconcile |
| เรียก `create-wallet` หลังสมัคร | เลื่อนออกจาก MVP (D-022) | หลัง MVP |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-10-17` Turnstile token ใน signUp / ส่งรหัสทางอีเมล / ส่งซ้ำ ผ่าน `lib/captcha` + `<CaptchaWidget />`
- `2026-10-16` W3 C3: `POST /api/login` (นับ login ผิด 5 ครั้ง/15 นาที ต่อ IP+อีเมล → 429, บันทึก `login_events`), migration 0004, widget Turnstile, D-024
- `2026-10-16` push W2 + เปิด PR #7 (stacked บน #6), สร้าง `.env` ที่ root, เริ่มแผน W3 C3
- `2026-10-14` แผน + โค้ด W2: สถาบัน/ออก/เพิกถอน/ตรวจสอบใบรับรองบนเชน, D-020–D-023, ใช้ pdfkit แทน pdf-lib (วรรณยุกต์ไทยซ้อนกัน), สคริปต์ `demo:e2e`
- `2026-10-13` spec MVP ถึง 16 พ.ย. (D-018) + แผน W1
- `2026-10-13` Security hardening (0003): ล็อกคอลัมน์สถาบัน, `can_issue` ต้อง approved, default privileges, gitleaks + audit gate + pre-commit, D-013–D-017
- `2026-10-13` Phase 1 Task 1–11: migration 0001/0002 + pgTAP, seed, auth (สมัคร 5 ขั้น, เข้าสู่ระบบ + รหัสยืนยัน 6 หลัก), guards, layout 3 โซน, D-010–D-012
- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
- `YYYY-MM-DD` เริ่มโปรเจกต์ — สร้างเอกสาร PROJECT_PLAN / WORKFLOW / CLAUDE / PROGRESS
