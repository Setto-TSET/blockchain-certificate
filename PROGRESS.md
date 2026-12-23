# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-12-23` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** หลัง MVP — **beta 0.0.0.19** (2026-12-22): แก้จุดผิดจากการตรวจทาน 0.0.0.18; ก่อนหน้า **0.0.0.18** (2026-12-22): ระบบเร็วขึ้น (D-079) + แก้ตัวอักษรไทยและ responsive มือถือ; migration 0030; รายละเอียดทุกเวอร์ชันอยู่ใน `VERSIONING.md`; ก่อนหน้า **0.0.0.14** (branch `release/beta-0.0.0.14`, 2026-12-21): แบบเกียรติบัตรของสถาบัน (D-073, PR #59) + โลโก้ใหม่/หัวโปรไฟล์ (D-068) + แสดงอีเมลบนแฟ้มที่แชร์ (D-070) (PR #60) + การ์ดตัวอย่างหน้าแรกเล่นเอง (D-072, PR #64) + platform_admin หาบัญชีด้วยอีเมลตรงตัว (PR #62); ไม่มี migration; ก่อนหน้า **0.0.0.13** (2026-12-21): ลายเซ็นผู้ลงนาม (D-071) + บังคับขั้นรหัสทางอีเมลใน RLS (D-069), migration 0028–0029
- **ตรวจ prod 2026-12-21:** deploy `362e9b0` (beta 0.0.0.14) สำเร็จทั้ง `certchain-web` และ `certchain-api`; `/api/health` ตอบ `{"ok":true}`; เปิดเว็บจริงเห็นโลโก้ใหม่ (D-068) แล้ว — ยังไม่ได้ลองหัวโปรไฟล์/แบบเกียรติบัตรของสถาบันบน prod
- **ตรวจ prod 2026-12-10:** deploy `58d1609` สำเร็จ เว็บจริงมีโค้ด D-061 แล้ว; Lighthouse 12 (4 หน้าสาธารณะ) Accessibility/Best Practices/SEO 100 ทุกหน้า, Performance เดสก์ท็อป 97–98 มือถือ 78–85 (LCP มือถือ ~3.4–3.7 s จำลอง Slow 4G, ติดที่ SPA + supabase ในก้อนหลัก)
- **PR:** merge เข้า `main` ถึง #66 แล้ว (ล่าสุด #59, #60, #62, #64, release #66 เมื่อ 2026-12-21); ไม่มี PR เปิดค้าง
- **UI ใหม่ 10 แบบ (D-084):** ผู้ใช้เลือกใช้ทุกแบบ; **รอบ 1 เขียนเสร็จแล้ว 2026-12-23** (กระดิ่ง + `/notifications`, ลำดับเหตุการณ์, ตารางเรียง/เลือกหลายแถว, migration 0034) commit แล้ว แต่ยังไม่ได้รัน `db:test` (ไม่มี Docker) ต้องรันก่อนปล่อยเวอร์ชัน; เหลือรอบ 2 และ 3 ตาม D-084
- **Redesign Teal Mint (D-085):** อนุมัติแบบแล้ว เอกสารแบบเขียนแล้ว 2026-12-23 รอผู้ใช้ตรวจ จากนั้นเขียนแผนชุดที่ 1 (พื้นฐานและสถาบัน); ยังไม่แตะโค้ด
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** ทดสอบเอกสารขึ้นเชนจริง (D-047) → ลองฟีเจอร์ beta 0.0.0.7–0.0.0.8 บน prod ทีละขั้น → ถ่าย screenshot ใหม่สำหรับเล่ม → เช็กลิสต์ `docs/demo-script.md` ข้อ ข–ฉ → ตั้ง pg_cron `reconcile-txs` + `purge-trash`
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| ชื่อผู้ควบคุมข้อมูลในหน้านโยบาย (D-056) | 👤 กรอกชื่อ/อีเมล/ที่อยู่ใน `LegalPage.tsx` | 2026-11-29 |
| Phase 1 Task 12 | ✅ link + push 0001–0002 + seed super_admin + ตั้งค่า Auth/SMTP/templates (2026-10-19); ✅ CAPTCHA (2026-10-21); 👤 เหลือยืนยัน Rate Limits 300/5 นาที และทดสอบสมัครด้วยอีเมลจริง | 2026-10-13 |
| เตรียมเดโม 16 พ.ย. | 👤 ทำตามเช็กลิสต์ `docs/demo-script.md`: ข้อ ข-1 (Gmail App Password, ตั้ง SMTP, `demo:set-email`, ปิด `TEST_OTP_BYPASS`), เติม ETH, ตั้ง `RESEND_API_KEY`/`EMAIL_FROM`, ลบสถาบันทดสอบ e2e (SQL อยู่ในเช็กลิสต์), ซ้อมบน prod, วิดีโอสำรอง | 2026-11-10 |
| ตรวจรูปถ่ายบน prod (D-035) | 👤 ยังไม่เคยลองกับ IPFS จริง — ถ้าได้ "เทียบกับต้นฉบับไม่ได้" ต้องตั้ง dedicated gateway | 2026-10-28 |
| ข้อมูลสำหรับเล่มที่ต้องใช้ prod | 👤 `bench:verify` 100 ครั้ง, Lighthouse, ภาพ Etherscan / IPFS / อีเมล, ภาพหน้าเว็บบน prod URL | 2026-11-07 |
| checkpoint ของ Phase ที่เป็น 🟡 (0, 2, 3, 5, 6, 7, 9) | 👤 ยืนยันว่าผ่าน แล้ว Claude เปลี่ยนเป็น ✅ | 2026-11-06 |

## ✅ Phase ที่ผ่านแล้ว

| Phase | สถานะ | วันที่ | หมายเหตุ |
|---|---|---|---|
| 0 Scaffold | 🟡 | 2026-09-30 | monorepo, CI (check/db/e2e/secrets), Vercel 2 project |
| 1 DB + Auth | 🔄 | 2026-10-13 | migration 0001–0008 ตรวจแล้วบน prod, 0009 apply ผ่าน Supabase GitHub integration ตอน merge #26 (ยังไม่ได้ตรวจ); 👤 เหลือยืนยัน Rate Limits 300/5 นาที + ทดสอบสมัครด้วยอีเมลจริง |
| 2 Contract | 🟡 | 2026-10-21 | `CertificateRegistry` บน Sepolia `0xFbcE…25e2` (D-033), test 32 ข้อ, ตาราง gas `docs/contract.md`; ยังไม่ verify บน Etherscan |
| 3 Edge หลัก | 🟡 | 2026-10-21 | issue / verify / revoke / retry บน `certchain-api.vercel.app`; `demo:e2e` บน Sepolia ผ่าน |
| 4 Edge เสริม | 🔄 | 2026-11-29 | reconcile cron (pg_cron), อีเมล + claim flow (D-034), ออกหลายใบจาก CSV ทำฝั่งเบราว์เซอร์ (D-053); ไม่ทำใน MVP: log center |
| 5 FE บุคคล | 🟡 | 2026-11-29 | แฟ้มสะสมผลงาน, อัปโหลด, ข้อมูลส่วนตัว, สถาบันของฉัน + คำขอเข้าร่วม (D-051), ภาพรวม, ตั้งค่าบัญชี (D-055) |
| 6 FE สถาบัน | 🟡 | 2026-11-29 | ลงทะเบียน, ข้อมูลสถาบัน, ออกใบรับรอง + รหัส/แชร์ (D-058), ใบที่ออกแล้ว + เพิกถอนพร้อมดูไฟล์ (D-060), แม่แบบ (D-050/D-054), สมาชิก + คำขอเข้าร่วม (D-051), งานหลายใบ (D-053/D-059) |
| 7 FE public+admin | 🟡 | 2026-10-28 | หน้าแรก directory, `/search`, `/org`, `/p`, `/verify` ทุกชนิดไฟล์ (D-035), แอดมินอนุมัติ/ระงับ |
| 8 Notif+settings | 🔄 | 2026-11-29 | แจ้งเตือนในแอป (แถว DB) + อีเมล, หน้าตั้งค่าบัญชี (D-055); กระดิ่ง/`/notifications` ยังไม่ทำ |
| 9 Testing | 🟡 | 2026-10-28 | vitest api/web, pgTAP, Playwright core flow + ไฟล์ที่ถูกแก้, `docs/security-tests.md`, การทดลอง `docs/experiments/` |
| 9.5 Wallet paid (optional) | ⬜ | | |
| 10 Prod + เอกสาร | 🔄 | 2026-11-06 | ภาพหน้าจอทุกบทบาท `docs/screenshots/` (E5); เหลือ E3 (prod แยก?), ภาพบน prod URL, วิดีโอสำรอง |

(⬜ ยังไม่ทำ / 🔄 กำลังทำ / 🟡 ขอบเขต MVP เสร็จ รอผู้ใช้ยืนยัน checkpoint / ✅ ผ่าน checkpoint แล้ว)

## 📦 ของจริงที่มีอยู่แล้ว (อย่าสร้างซ้ำ)

| ของ | ค่า/ตำแหน่ง |
|---|---|
| Supabase project (dev) | `pnynjlyxlzsauinsqiog` (ชื่อ `blockchain-certificate`, ap-southeast-1; link ไว้ที่ checkout หลัก) |
| Contract address (Sepolia) | `0xFbcE5F3961356B84E637D0A84eCb5199181b25e2` (รุ่นที่ 2, D-033, 2026-10-21; owner = system wallet; ยังไม่ verify บน Etherscan) — รุ่นแรก `0xCDb8…9b80` เลิกใช้ |
| System wallet address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (Sepolia, 2026-10-21; ใบเดียวกับ deployer; key ใน `.env` + สำรองที่ `.env.wallet-backup`) |
| Deployer address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (ใบเดียวกับ system wallet — testnet เท่านั้น; ก่อนหน้านี้ key หาย 2 ใบ) |
| Migrations ที่ push แล้ว | `0001`–`0009` ตรวจด้วย `supabase migration list --linked` แล้ว; `0010`–`0029` (ล่าสุด `0029_signer_signature`) ขึ้นผ่าน Supabase GitHub integration ตอน merge เข้า `main` — ยังไม่ได้ตรวจ migration list |
| Supabase ใน Docker | `supabase.exe start` ฝั่ง Windows; `.env.local` ชี้ให้เว็บ/API ในเครื่องใช้; seed `--dev` แล้ว; Mailpit `:54324`, Studio `:54323` |
| API routes ที่ deploy แล้ว | ทุก route บน `https://certchain-api.vercel.app` (`/api/health` ตอบ 200 เมื่อ 2026-12-21); env ที่ตั้งแล้วตาม changelog 2026-10-21: Supabase, `CRON_SECRET`, `WALLET_ENC_KEY`, `APP_URL`, ค่าเชน, `PINATA_JWT`, Turnstile, `TEST_OTP_BYPASS` (ยังเปิดอยู่); ยังไม่ได้ตั้ง `RESEND_API_KEY` / `EMAIL_FROM` |
| เว็บ prod | `https://blockchain-certificate-2lxu.vercel.app` (Vercel `certchain-web`; ตรวจ 2026-12-21: เป็นรุ่น beta 0.0.0.14 `362e9b0`) |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| re-encode รูป (`sharp`), AV engine, รูปโปรไฟล์, ไฟล์ > 4 MB | ตัดขอบเขต MVP (D-027) | หลัง MVP — เขียนเป็นข้อจำกัดในบท 5 |
| ลงทะเบียน 4 ขั้น + หลักฐาน, ออกใบ 6 ขั้น + พรีวิว PDF, เพิกถอนหลายใบ | ตัดขอบเขต MVP (D-025) | หลัง MVP |
| ทดสอบ C2 end-to-end (ลงทะเบียน → อนุมัติ → ออกใบ + reauth → เพิกถอน) บน Supabase local + Hardhat | เครื่องนี้ไม่มี Docker | ตอนเปิด Docker / ต่อ Supabase จริง |
| อีเมลแจ้ง login จากอุปกรณ์ใหม่ (§11) | นอก MVP | หลัง MVP (ข้อมูลอยู่ใน `login_events` แล้ว) |
| ยังไม่ซ่อม nonce gap อัตโนมัติ | ใช้สคริปต์มือ `fill-nonce-gap` พอสำหรับ MVP | ถ้า gap เกิดซ้ำ ให้ตรวจจับใน reconcile |
| `update-recipient` (แก้อีเมลผู้รับของใบที่ยังไม่ถูกผูก) | พิมพ์อีเมลผิดให้เพิกถอนแล้วออกใหม่ (D-034) | หลัง MVP |
| อีเมลจาก `onboarding@resend.dev` ส่งได้เฉพาะเจ้าของบัญชี Resend | ยังไม่มีโดเมน | 👤 ยืนยันโดเมนใน Resend แล้วเปลี่ยน `EMAIL_FROM` |
| เรียก `create-wallet` หลังสมัคร | เลื่อนออกจาก MVP (D-022) | หลัง MVP |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-12-22` D-083: Log การตรวจสอบเกียรติบัตรและการลบ (ใคร เมื่อไร อะไร); migration 0033; branch `feat/verify-delete-logs` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` D-082: แอดมินสูงสุดดู Log ได้ทุกหมวด + ตาราง Log เป็นการ์ดบนมือถือ; migration 0032; branch `feat/all-logs` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` D-081: รหัสของเกียรติบัตรแสดงเฉพาะในลิงก์แชร์ หน้าตรวจสอบแสดงภาพตัวอย่างที่เบลอรหัส; branch `feat/codes-only-when-shared` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` หน้าเทียบไฟล์สำเนาไม่แสดงภาพ/ข้อความของต้นฉบับแล้ว (D-080); branch `fix/copy-check-original` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` D-080: ไฟล์ต้นฉบับของเกียรติบัตรดาวน์โหลดได้ทางลิงก์แชร์ของเจ้าของเท่านั้น หน้าตรวจสอบแสดงแค่ผล; branch `feat/share-link-download` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` ปิดที่เก็บไฟล์เกียรติบัตร (bucket `certificates`) ไม่ให้เปิดได้โดยไม่เข้าสู่ระบบ: migration 0031 + pgTAP; branch `fix/private-cert-files` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` หน้าตรวจสอบเอกสารบนมือถือ: ปุ่มการ์ด/ตารางชิดซ้าย, รูปโปรไฟล์อยู่ระดับเดียวกับช่องค้นหา, "เจ้าหน้าที่/ถูกเพิกถอน" ไม่ขาดกลางคำ; branch `fix/phone-toolbar` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` แก้จากภาพมือถือจริงของผู้ใช้: ข้อความปุ่มหน้าแรกอยู่กลาง, "อัปโหลด/คิวอาร์โค้ด/บล็อกเชน" ไม่ขาดกลางคำ, จุดไข่ปลาชื่อสถาบันไม่โดนตัด; branch `fix/phone-screenshots` (ยังไม่ขึ้นเวอร์ชัน)
- `2026-12-22` **beta 0.0.0.19** (tag `v0.0.0.19`, branch `release/beta-0.0.0.19`): แก้จุดผิดจากการตรวจทานบนมือถือ/แท็บเล็ตทุกบทบาท + `orderedImages` ให้ไฟล์เกียรติบัตรเหมือนเดิมทุกครั้ง; ตรวจแล้ว migration 0001–0030 อยู่บน prod ครบ; ไม่มี migration ใหม่
- `2026-12-22` ตรวจทาน 0.0.0.18 ซ้ำที่จอมือถือ (ป๊อปอัป, ฟอร์มหลายขั้น, หน้าผู้ดูแลระบบสูงสุด): ช่องรหัสยืนยันครบ 6 ช่อง, ปุ่มย้อนกลับไม่แตกบรรทัด, อักษรย่อในวงกลมเล็กไม่หาย, จุดจัดวางเล็ก ๆ; branch `fix/review-0.0.0.18`
- `2026-12-22` **beta 0.0.0.18** (tag `v0.0.0.18`, branch `release/beta-0.0.0.18`): รวมงานระบบเร็วขึ้น (D-079), ตัวอักษรไทยตกบรรทัด และ responsive มือถือ; migration 0030
- `2026-12-22` แก้ responsive มือถือจากภาพจริง (โหมดเดโม จอ 320/360/390px ราว 40 หน้า): เมนูหน้าสาธารณะไม่ตัดคำ, หน้าเพิกถอน/หน้าแรกไม่ล้นจอ, ปุ่มคำขอไม่ชนขอบ, หัวข้อไม่ตัดกลางคำ (`KeepWords`); branch `fix/mobile-responsive`
- `2026-12-22` แก้ตัวอักษรไทยตกบรรทัดบนมือถือ (`wrap-anywhere` แทน `break-all`, หัวข้อหน้าแรกบนจอ 320px, ปุ่มยาวตัดบรรทัดได้, ลิงก์ในเมนูสถาบัน) + อัปเดต parse5 8.1.1; ยังไม่ได้ดูบนมือถือจริง; branch `fix/mobile-thai-wrap`; ค้าง: test ลายเซ็นใน `render.test.ts` ได้ไฟล์ PDF ไม่ตรงกันเป็นบางครั้ง ยังไม่ได้หาสาเหตุ
- `2026-12-22` D-079 ทำให้ระบบเร็วขึ้น: API ย้ายไป sin1, JS เริ่มต้น 239→194 KB (gzip), ใช้ข้อมูลซ้ำ 30 วินาที, RLS ตรวจครั้งเดียวต่อ query (migration `0030`; 20,000 แถว ~2,050→~2 ms ใน DB ในเครื่อง), ฟอนต์อยู่ในเว็บเอง; branch `perf/faster-loading`
- `2026-12-21` D-075 หน้าข้อมูลสถาบันเป็นการ์ดหัว + แท็บซ้าย (ข้อมูลสถาบัน/ช่องทางติดต่อ/สถานะการยืนยัน) และรายละเอียดสถาบัน/สมาชิกของเจ้าหน้าที่เปลี่ยนจากป๊อปอัปเป็นโครงเดียวกัน (`?id=`); `ProfileHero` รองรับโลโก้และไม่มีตัวเลขได้; branch `feat/profile-layout-inst-admin`
- `2026-12-21` D-074 ทุกบทบาทเข้าสู่ระบบแล้วไปหน้า `/`; เมนู "หน้าหลัก" ทุกโซนชี้ `/`, หน้าสรุปสถาบัน/เจ้าหน้าที่เป็นเมนู "ภาพรวม" + ลิงก์ภาพรวมในแถบเมนู ☰ บนหน้าแรกและเมนูบัญชี; ลบ `homePath()`; branch `feat/home-after-login`
- `2026-12-21` D-078 ปุ่มคัดลอกสลับแบบ crossfade + blur, ปุ่มบันทึกข้อมูลส่วนตัว/ข้อมูลสถาบันเต้นวงเขียวเมื่อสำเร็จ; branch `feat/micro-feedback`
- `2026-12-22` **beta 0.0.0.17** (tag `v0.0.0.17`, branch `release/beta-0.0.0.17`): รวม PR #74 (D-078); ไม่มี migration
- `2026-12-21` **beta 0.0.0.16** (tag `v0.0.0.16`, branch `release/beta-0.0.0.16`): รวม PR #71 (D-076), #72 (D-077); ไม่มี migration
- `2026-12-21` D-077 ปรับ UI หน้าย่อยหลังเข้าสู่ระบบ: หัวข้อไม่มีป้ายเขียว, หัวข้อภาพรวมตรงเมนู, รายชื่อสถาบัน/คำขอเป็นแถวกะทัดรัด, การ์ดเอกสารมีสถานะเป็นคำ + วันที่, หน้าอัปโหลดของสถาบันมีช่องตัวอย่าง; branch `chore/ui-audit-roles`
- `2026-12-21` D-076 หน้าสาธารณะเต็มจอ (กรอบ 1240px เป็นสูงสุด 1920px, การ์ดต่อแถวเพิ่มบนจอกว้าง); branch `feat/wide-layout`
- `2026-12-21` **beta 0.0.0.15** (tag `v0.0.0.15`, branch `release/beta-0.0.0.15`): รวม PR #68 (D-074), #69 (D-075); ไม่มี migration
- `2026-12-21` **beta 0.0.0.14** (tag `v0.0.0.14`, branch `release/beta-0.0.0.14`): รวม PR #59 (D-073, เดิมใช้เลข D-068 ซ้ำกับ #60 จึงเปลี่ยนเลข), #60 (D-068, D-070), #62, #64 (D-072); ไม่มี migration
- `2026-12-21` **beta 0.0.0.13** (tag `v0.0.0.13`, branch `release/beta-0.0.0.13`): รวม PR #57, #58, #61 (D-069), #63 (D-071) + vite 8.4.4; migration 0028–0029
- `2026-12-20` D-072 การ์ดตัวอย่างการตรวจสอบหน้าแรกเล่นเองวน 4 สถานะ (หยุดพัก/ปุ่มหยุด/ไม่เล่นเมื่อ reduced motion) + แถบ lime เลื่อน, ปุ่มยุบ 3D, text roll ปุ่มตรวจสอบ, ☰→X, จุด carousel แบบหนอน; test web ผ่าน
- `2026-12-20` security audit lead 2: เพิ่ม platform_admin หาบัญชีด้วย `confirmed_profile_id` (ตรงทั้งอีเมลและต้องยืนยันอีเมลแล้ว) แทน `.ilike()` ที่ `_` จับอักษรใดก็ได้ — ทดสอบบน Supabase local: เดิม `attacker_k@` เจอ `attackerxk@` ตอนนี้ไม่เจอ
- `2026-12-20` D-071 ลายเซ็นผู้ลงนาม: อัปโหลดรูปลายเซ็นในหน้าแม่แบบเกียรติบัตร ลบพื้นหลังในเบราว์เซอร์ (canvas + แถบความเข้ม), bucket ส่วนตัว `signatures` + `institutions.default_signature_path` (migration `0029`, pgTAP), พิมพ์เหนือเส้นผู้ลงนามเฉพาะเมื่อชื่อตรงกับผู้ลงนามที่บันทึก, เปลี่ยนชื่อ = ลบลายเซ็น; branch `claude/signer-signature-cb67d2` (draft PR, ต้อง merge หลัง #61 เพราะลำดับ migration)
- `2026-12-20` D-070 ตัวเลือก "อีเมล" ในความเป็นส่วนตัว (ค่าเริ่มต้นซ่อน) + แสดงอีเมลเป็นลิงก์ใน `/p/:slug` แท็บ "เกี่ยวกับ" เมื่อเจ้าของเลือก; API `public-portfolio` ส่ง `email` แบบ opt-in; ไม่มี migration; เล่มรูปที่ 26 ต้องถ่ายใหม่
- `2026-12-20` D-069 security audit (standard, ผลอยู่นอก repo ที่ `~/security-audit-skill/blockchain-certificate/run-1`): 0 confirmed, 19 needs_validation; แก้ lead 1 ก่อน — migration `0028_db_otp_gate.sql` บังคับขั้นรหัสทางอีเมลใน RLS (staff/owner/admin/issuer ที่ token มีแค่ amr=password ไม่ได้สิทธิ์สูง) + pgTAP `0028_db_otp_gate.test.sql`; test เดิมเติม `amr` otp ใน claims; pgTAP ผ่าน 196/196 บน Supabase local; ทดสอบผ่าน PostgREST จริง: staff ที่ใช้รหัสผ่านอย่างเดียว ก่อนแก้อ่าน profiles ได้ 4 แถว หลังแก้ได้ 1 แถว (ของตัวเอง) ส่วน staff ที่ผ่านรหัสแล้วได้ 4 แถวเหมือนเดิม
- `2026-12-18` D-068 โลโก้ใหม่วาดเป็น SVG สีเว็บ (`BrandMark` + `favicon.svg`): ตัว C เป็นโซ่ + เครื่องหมายถูก + `ProfileHero` และแท็บซ้าย (`PillTabs side`) ที่ `/me/profile` และ `/p/:slug`; ซ่อนปุ่มตาของ Edge (`::-ms-reveal`) ที่ซ้อนกับปุ่มของ TextField; อัป vite 8.4.4 พ้น GHSA-p4f5-76q4-ffq7 (audit gate); PR #60 (draft) ไม่มี migration
- `2026-12-16` D-073 แบบเกียรติบัตรของสถาบัน ในงานออกเกียรติบัตรหลายใบ: อัปโหลดภาพเปล่า + คลิกวางชื่อผู้รับ → ระบบพิมพ์ชื่อแต่ละคน + คิวอาร์; ตัววาดแยก `customCert.ts` (ไม่แตะ `render.ts`), `upload-image` `cert_background`, `custom` ใน `metadata` (ไม่มี migration); หน้าทดลองในเครื่อง `apps/web/custom-lab.html` + `custom-lab-server.ts`; merge แล้วใน beta 0.0.0.14 (PR #59; เดิมเลข D-068 ชนกับ PR #60 จึงเปลี่ยนเป็น D-073)
- `2026-12-14` D-067 skeleton ตามรูปหน้า (แฟ้ม/สถาบัน/โปรไฟล์/dashboard/ไฟล์ที่แชร์) + micro-interaction (ปุ่ม loading มีวงแหวน, ปุ่มคัดลอกขึ้น ✓, ลูกศรขยับ) PR #56 เข้า `main` เป็น **beta 0.0.0.12** (tag `v0.0.0.12`); ไม่มี migration
- `2026-12-14` ตรวจ UI/UX ทั้งเว็บด้วยสกิล impeccable/web-design-guidelines/accessibility-review/design-critique (`docs/ux-review-2026-12-14.md`, 16/20) แล้วแก้: ตารางเลื่อนข้างทั้งหน้า (DataTable `relative`), เป้ากด 44px (ลิงก์ค้นหา, ปุ่มแท็บ/ตัวกรอง, ลิงก์ติดต่อ `/org`, สวิตช์ตั้งค่า), `overscroll-contain` ในป๊อปอัพ/เมนู; รวม #57 รอขึ้นรุ่นรอบถัดไป (ยังเป็น 0.0.0.12)
- `2026-12-13` **beta 0.0.0.11** (tag `v0.0.0.11`, branch `release/beta-0.0.0.11`): รวม W1–W4 (PR #49–#52), D-065 (PR #53), D-066 + ค้นหาใหม่คงแท็บเดิม (PR #54) เข้า `main` เป็น PR เดียว; ไม่มี migration
- `2026-12-12` D-066 ลูกเล่นการเคลื่อนไหว (เลื่อนแล้วโผล่, การ์ดเอียง, ตัวเลขนับ, ปุ่มกระเพื่อม, แท็บเลื่อน) branch `redesign/shoppe-motion` ซ้อนบน W4 — รอ merge พร้อมชุด Shoppe
- `2026-12-11` D-064: จัด layout ตาม Figma Shoppe 4 หน้า สีคง Positivus — spec `docs/superpowers/specs/2026-12-11-shoppe-layout-design.md`; W1 (`Carousel`, `AvatarRail`, หน้าแรก carousel แฟ้มแนะนำ + แถวโลโก้สถาบัน) = draft PR #49 เข้า branch `redesign/shoppe-layout` ไม่เข้า `main` ก่อน 17 ธ.ค.; W2 หน้าค้นหา (`PillTabs` แคปซูลสลับ บุคคล/สถาบัน เก็บใน `?tab=`, การ์ดสถาบันเป็นโลโก้สี่เหลี่ยม) = draft PR ซ้อนบน #49 = PR #50; W3 ป๊อปอัปสมัคร/เข้าสู่ระบบ (`AuthCard` คอลัมน์เดียว + ก้อน blob, ช่องกรอก/ปุ่มแคปซูลผ่าน `.auth-card`, ขั้นสมัครเป็นจุด) = draft PR ซ้อนบน #50 = PR #51; W4 `/p/:slug` (รูปวงกลม, แคปซูลข้อมูลย่อ/ทักษะ ≤ 6, เกียรติบัตร carousel เมื่อ ≥ 3 ใบ, ผลงานเป็นกริดการ์ด) = draft PR ซ้อนบน #51; บันทึก D-064 ใน DECISIONS.md แล้ว — รอผู้ใช้สั่ง merge หลัง 17 ธ.ค. (เวอร์ชันตอน merge = 0.0.0.11 ผู้ใช้ยืนยัน 2026-12-11) + ถ่ายภาพก่อน/หลังลง `docs/redesign/shoppe/`
- `2026-12-11` D-065: ระยะบรรทัดหัวข้อ 1.35 → 1.5 (`--leading-heading`), กฎหัวข้อใน `index.css` ย้ายเข้า `@layer base` ให้ `leading-*` ทับได้, ลบ `leading-[1.65]!` ในแฟ้มสาธารณะ = draft PR #53 ซ้อนบน #52 (ภาพก่อน/หลังอยู่ branch `pr-assets/heading-line-height` ลบได้หลัง merge)
- `2026-12-11` แก้ UX review ข้อ 4–19 (`docs/ux-review-2026-12-11.md`): D-063 ปุ่มย้อนกลับในเนื้อหา + title ต่อหน้า, `/verify/<รหัสผิด>` เปิดฟอร์มกรอกรหัสพร้อมค่าเดิม, รหัสว่างขึ้น "ยังไม่ได้กรอกรหัส", หน้าค้นหามีสถานะกำลังค้นหา/คำเชิญ/คำแนะนำแยกหมวด, การ์ดสถาบันเป็นแถวเตี้ย, `/org/:id` ปุ่มตรวจสอบเด่น + `/org/<ไม่มี>` ขึ้น "ไม่พบสถาบันนี้", หน้าแรกซ่อนแฟ้มแนะนำเมื่อว่าง, modal ลงทะเบียนฟอร์มกว้างขึ้น, ปุ่มเลือกบทบาทมีชื่อ, ลิงก์ท้ายหน้า 44px, hash เดโมย่อ, CLAUDE.md ใช้ "เกียรติบัตร"; ข้อ 3 (ลบสถาบันทดสอบบน prod) รอผู้ใช้ — merge แล้ว (PR #47)

- `2026-12-11` **beta 0.0.0.10** (tag `v0.0.0.10`, branch `release/beta-0.0.0.10`): D-062 + แก้หน้าตรวจสอบรอ CAPTCHA + error ฟอร์มเลื่อนมาให้เห็น; ไม่มี migration — merge แล้ว (PR #45, `main` = `77ecd1b`), CI บน `main` ผ่านทุก job รวม e2e, prod มีโค้ดใหม่แล้ว
- `2026-12-11` D-062: บุคคลเข้าสู่ระบบแล้วใช้หน้าแรก `/` (☰ + ปุ่มบัญชี), แถบเมนูทุกบทบาทเป็น drawer ซ่อนเป็นค่าเริ่มต้น (`app/ZoneNav.tsx`), ลบ `MeDashboardPage`/`DirectoryShowcase`; 👤 ภาพรูปที่ 24 ในเล่มต้องถ่ายใหม่ — merge แล้ว (PR #45, 0.0.0.10)
- `2026-12-11` ทดลองใช้ prod แบบผู้เยี่ยมชม บันทึก 19 ข้อใน `docs/ux-review-2026-12-11.md`; แก้ข้อ 1 (หน้าตรวจสอบบอกให้ติ๊ก CAPTCHA แทน "กำลังตรวจสอบกับบล็อกเชน…" + code `captcha_missing`) และข้อ 2 (`FormError` เลื่อนตัวเองมาให้เห็นในกล่องที่เลื่อนได้) — merge แล้ว (PR #45, 0.0.0.10)
- `2026-12-10` **beta 0.0.0.9** D-061 redesign Positivus ทุกหน้า 3 บทบาท (PR #43, R0–R6 + audit /design, Hallmark, Impeccable), ภาพ before/after ใน `docs/redesign/`; ไม่มี migration — 👤 ส่งลิงก์ให้อาจารย์ที่ปรึกษาก่อน 17 ธ.ค.
- `2026-12-09` ตรวจ prod: เว็บ + API เป็น beta 0.0.0.8 (`18f7582`), CI ผ่านทั้งหมด; อัปเดตสถานะ Phase 4–8 ให้ตรงกับโค้ด (ไม่มีหน้า placeholder เหลือ)
- `2026-11-29` **beta 0.0.0.8** D-057 เจ้าของสถาบันได้รับการยืนยันเมื่ออนุมัติ (0026), D-058 รหัสเกียรติบัตร + แชร์ (ผลการออก/เอกสารที่อัปโหลด/สมาชิก), D-059 ออกหลายใบแบบติ๊กเลือกสมาชิก (0027), D-060 ดูไฟล์ก่อนเพิกถอน + แถบโหลดด้านบน, ค่าแก๊สแสดง Gwei/wei
- `2026-11-29` **beta 0.0.0.7** ปิดหน้าที่ยังไม่เสร็จทั้งหมด (agent 4 ตัว): D-053 ออกเกียรติบัตรหลายใบ CSV, D-054 แม่แบบเกียรติบัตร + ค่าเริ่มต้น (0024), D-055 ตั้งค่าบัญชี + ปิดช่องปิด 2FA เอง (0025), D-056 นโยบายความเป็นส่วนตัว/เงื่อนไข — 👤 กรอกชื่อผู้ควบคุมข้อมูล/อีเมล/ที่อยู่ใน `LegalPage.tsx`
- `2026-11-29` **beta 0.0.0.7** D-051 ผู้ใช้ทั่วไป/นักเรียน + คำขอเข้าร่วมสถาบัน (`request-join`, เมนูคำขอเข้าร่วมสถาบัน, ค้นหาสมาชิก, migration 0023) — 👤 แก้รูปเล่มบทที่ 2 คำว่า นักเรียน; D-052 เชนจำลองใน local (`scripts/local-chain.sh`)
- `2026-11-28` **beta 0.0.0.6** แก้ดูตัวอย่าง/สร้าง PDF บนเว็บจริงได้ 500: ฝังฟอนต์ในโค้ด + ไม่โหลด Helvetica (render อ่านไฟล์ 0 ครั้ง), หน้าเว็บแสดงสาเหตุจริงของ error
- `2026-11-28` **beta 0.0.0.5** web-quality #1: skeleton 200ms + รูปเฟด (`Img`) + cache `/assets` 1 ปี + รูปอัปโหลด cache 1 ปี; **แก้ CSP บล็อกรูป Supabase/IPFS/blob บนเว็บจริง**; ติดตั้ง skill ui-ux-pro-max/taste/design-motion-principles ที่ `~/.claude/skills`
- `2026-11-28` **beta 0.0.0.4** D-050 แม่แบบเกียรติบัตร 4 แบบ (ทางการ/ทันสมัย/มินิมอล/รางวัล) + ผู้ลงนาม + โลโก้ + ปุ่มดูตัวอย่าง (`preview-certificate`), ไม่มี migration
- `2026-11-28` **beta 0.0.0.3**: สถาบันที่ seed เป็น approved แต่ไม่มี address → ปุ่ม "ยืนยันสถานะ" ในรายชื่อสถาบัน (👤 เจ้าหน้าที่ต้องกดให้ มหาวิทยาลัยตัวอย่าง), วันที่อัปโหลดล็อก; แท็บเก่าหลัง deploy โหลด chunk ไม่ได้ → รีโหลดเองครั้งเดียว + หน้า error ภาษาไทย (`lib/chunkReload.ts`, `app/RouteError.tsx`)
- `2026-11-28` **beta 0.0.0.2**: อีเมล auth บน cloud ส่งรหัส 6 หลัก + Site URL https (`scripts/push-auth-emails.sh`), ลิงก์ลืมรหัสผ่านทุกหน้าเข้าสู่ระบบ (รวมเจ้าหน้าที่) กลับหน้าเดิม, `deploy.yml` (D-049) — 👤 เจ้าของ Vercel ต้องสร้าง Deploy Hook + ใส่ secret
- `2026-11-28` ปล่อย **CertChain beta 0.0.0.1** (branch `release/beta-0.0.0.1`, tag `v0.0.0.1`, GitHub pre-release) — กติกาเวอร์ชันใน `VERSIONING.md`; D-047 เอกสารที่ยืนยันแล้วขึ้น IPFS + เชน, nonce ซิงค์กับเชน (0021); แก้คัดลอกลิงก์บน http วงแลน

- `2026-11-28` SonarQube Community ใน Docker (`certchain-sonarqube`, :9000) + `scripts/sonar-scan.sh` + coverage (vitest v8): รอบแรก 8 issue (regex backtracking 3, PRNG 1, autoFocus 2, label 1, parseInt 1) แก้หมด → 0 bug / 0 vulnerability / 0 code smell / 0 hotspot, rating A ทุกด้าน, duplication 0%, coverage 54.2%, Quality Gate ผ่าน (new coverage 84.8%)

- `2026-11-28` D-046 ตรวจเอกสารที่อัปโหลด: หน้าคำขอยืนยันสถานะแยกแท็บ ทั้งหมด/สมาชิก/สถาบัน/เอกสาร, ดูตัวอย่าง ยืนยัน/ปฏิเสธ+เหตุผล (route `review-file`, migration 0020); หน้าอัปโหลดมีหลอด 0–100%, ตัวอย่างไฟล์, แก้ชื่อก่อนอัปโหลด, แจ้งเตือนมุมขวาล่าง "รอตรวจสอบยืนยัน"

- `2026-11-28` D-045 บัญชีเจ้าหน้าที่ผ่านการยืนยันอัตโนมัติ; สถาบันยืนยันสมาชิกได้ (อนุมัติคำขอ/ปุ่มยืนยันสถานะ); ทุกที่แสดง "ยืนยันโดย …" + ติ๊กบนการ์ดหน้าแรก; migration 0019

- `2026-11-28` เจ้าหน้าที่ระบบมีเมนู ข้อมูลส่วนตัว / อัปโหลดไฟล์ / ไฟล์ของฉัน ในโซน `/admin` (ใช้หน้าเดียวกับนักเรียน; ข้อมูลการทำงาน = หน่วยงาน + ตำแหน่ง); การ์ดโปรไฟล์ลิงก์ไป `/admin/profile` สำหรับเจ้าหน้าที่

- `2026-11-28` impeccable polish + animate โซนหลังเข้าสู่ระบบ: โฟกัสคีย์บอร์ดในเมนูสีเข้มมองเห็นได้, เอาขอบซ้ายหนาออกจากกล่องข้อผิดพลาด/toast, ไอคอนแทนอักษร ✓?✕ ↑↓, ปุ่มย้อนกลับเป็นวงกลมบนมือถือ; motion: แถบเมนู lime เลื่อนตามหน้า (View Transitions), พับเมนูนุ่ม, การ์ดโปรไฟล์ขยายจากรูป, การ์ดไล่ทีละใบ, toast/ข้อผิดพลาดมีจังหวะ; รองรับ reduced motion

- `2026-11-27` D-044 ออกจากระบบอัตโนมัติเมื่อไม่ใช้งาน 15 นาที (ทุกแท็บรวมกัน) → หน้าหลัก + ป๊อปอัพหมดเวลาการเชื่อมต่อ; หลอดนับถอยหลังในการ์ดโปรไฟล์ + เวลาที่เหลือในแถบเมนู

- `2026-11-27` D-043 แท็บ "เหรียญเข้า-ออก" ใน ประวัติการทำรายการและรายงาน: ยอดคงเหลือ/เข้า/ออก/ค่าแก๊ส + ตารางทุกธุรกรรมของกระเป๋าระบบจาก Blockscout (route `wallet-history`), กรองเข้า/ออก, ส่งออก CSV; เติม 0.05 ETH จาก Google faucet แล้ว (ยอด 0.0874)

- `2026-11-27` เติมค่าแก๊ส Sepolia ที่ /admin/system: ที่อยู่กระเป๋าระบบ + คัดลอก + คิวอาร์ (EIP-681), ลิงก์ faucet ทางการ 4 แห่ง (เปิดเอง ไม่ใช้บอท), ปุ่มโอนจาก MetaMask (สลับเป็น Sepolia ให้อัตโนมัติ, ≤ 1 ETH/ครั้ง); หน้าหลักเจ้าหน้าที่ (super_admin) เตือนเมื่อแก๊สพอออกได้ < 20 ใบ

- `2026-11-27` โครงหน้าหลังเข้าสู่ระบบแบบ file manager: แถบเมนูสีเข้มพับเป็นแถบไอคอนได้ (จำค่าไว้, มือถือเป็นลิ้นชัก) ไอคอนจาก Figma sidebar kit (Material) 5 ตัว + วาดเพิ่มบนกริดเดียวกัน, แถบบนมีช่องค้นหา + ปุ่มโปรไฟล์, breadcrumb; ปุ่มย้อนกลับทุกหน้าลอยมุมขวาล่าง

- `2026-11-27` ปุ่มโปรไฟล์มุมขวาบนทุกหน้าหลังเข้าสู่ระบบ (การ์ดโปรไฟล์โดยย่อ + เวลาที่เหลือของสิทธิ์ทำรายการสำคัญ 5 นาที + ออกจากระบบ); หน้า คลังไฟล์ และ ตรวจสอบเอกสาร เป็นแบบ file manager (ไทล์ประเภทไฟล์พร้อมจำนวน, ไฟล์ล่าสุด, ตาราง) คงสี Positivus

- `2026-11-27` D-042 หน้าจอทั้ง 3 บทบาทตามเล่ม (บทที่ 2 รูป 5–48): คำ "เกียรติบัตร", เมนูหลักตามเล่ม + เมนูเพิ่มเติม, เลือกบทบาทก่อนเข้าสู่ระบบ, ลงทะเบียนนักเรียน/สถาบันแยกฟอร์ม, สถาบัน (การ์ดนักเรียน, ข้อมูลสถาบัน+Facebook, อัปโหลดไฟล์เกียรติบัตรเองได้, เอกสารที่อัปโหลดแบบการ์ด, เพิกถอนหลายใบ), นักเรียน (ความเป็นส่วนตัวรายช่อง, ตรวจสอบเอกสาร ✓/?/✕, แชร์หลายไฟล์ลิงก์เดียว), เจ้าหน้าที่ (กราฟวงกลม, การ์ดสถาบัน/สมาชิก, ลบบัญชี, ยืนยันสถานะสมาชิก, เลือกหลายรายการ); migration 0014–0018

- `2026-11-27` หน้า `/me/dashboard` (ภาพรวม) เป็นหน้าหลักหลังเข้าสู่ระบบ: สรุปแฟ้มของฉัน + การ์ดแฟ้มสะสมผลงานแนะนำ (ไม่รวมของตัวเอง) + การ์ดสถาบัน; ป๊อปอัพทุกอันขึ้นกลางจอ; สคริปต์แชร์วงแลน
- `2026-11-27` D-041 ระบบแชร์ไฟล์: ลิงก์แชร์ผลงานรายชิ้น (หมดอายุ/ยกเลิกได้, `/s/:token`) + แชร์ใบรับรอง (ลิงก์ตรวจสอบ + ดาวน์โหลด PDF) + คิวอาร์โค้ด, migration 0013
- `2026-11-27` D-040 การ์ดแนวตั้งหน้าแรก (แฟ้มแนะนำ + สถาบัน) + อัปโหลดรูปโปรไฟล์/โลโก้ (`upload-image`, migration 0012, bucket `public-images`) + หัวหน้าแฟ้ม/สถาบันมีรูปใหญ่
- `2026-11-27` D-039 คลังไฟล์ (IPFS + ที่เก็บไฟล์ระบบ) + ถังขยะ 30 วัน + cron `purge-trash`, migration 0011 — 👤 ต้องสร้าง Pinata key ที่มีสิทธิ์ unpin และตั้ง pg_cron `purge-trash`
- `2026-11-27` impeccable finish review 2 รอบ: แก้ล้นจอมือถือ, ตัวอักษร 16px, ลบอีโมจิ (ใช้ `CertStatusBadge`), เมนูข้าง, ป๊อปอัพสมัคร; D-038 ลืมรหัสผ่าน (OTP) — ✅ ตั้งแม่แบบ Reset Password บน cloud แล้ว (2026-11-28, `scripts/push-auth-emails.sh`)
- `2026-11-27` D-037 เมนูโซนครบ: ภาพรวมสถาบัน/แอดมิน, ประวัติการทำรายการ (+CSV), สมาชิก + รหัสเชิญ + `/join/:code`, ผู้ใช้ (ระงับ/คืนสถานะ), เจ้าหน้าที่ระบบ, ศูนย์ log 5 แท็บ, ตั้งค่าระบบ; API ใหม่ 7 ตัว; migration 0010; test เว็บ 130 / API 257
- `2026-11-14` D-037 Positivus: token + หน้าแรก + `/verify` + ป๊อปอัพเข้าสู่ระบบ/สมัคร (ภาพจาก Figma AI) + ตัวเลือก "สถาบัน" ตอนสมัคร + ปุ่มย้อนกลับทุกหน้า + ปุ่มรูปตาช่องรหัสผ่าน
- `2026-11-13` แก้สมัครไม่ได้บน production: SMTP Username ใส่ host แทนอีเมล (TROUBLESHOOTING); Supabase ใน Docker + `dev:local` (API บน Node ไม่ต้อง vercel login)
- `2026-11-13` D-036: ใช้ Supabase project เดิม, บัญชีบนเวทีทาง A, Supabase Auth → Gmail SMTP; `pnpm -C apps/api demo:set-email` ย้ายบัญชีเดโมไปอีเมลจริง; เช็กลิสต์ข้อ ข-1, `setup-auth.md` (Gmail SMTP), `test-accounts.md`, `security-tests.md`; merge #32
- `2026-11-10` merge #31 (คู่มือการใช้งาน); `docs/demo-script.md`: เช็กลิสต์เตรียมเดโมรวมที่เดียว (ตัดสินใจ, ตั้งค่า prod, ซ้อม, ข้อมูลสำหรับเล่ม, เช้าวันเดโม, คำถามกรรมการ) + สคริปต์ช่วงตรวจสอบใช้ D-035 (รูปถ่าย/ใบปลอม แทน "แก้ 1 จุด → ไม่พบข้อมูล" ซึ่งไม่จริงแล้ว) + SQL ลบสถาบันทดสอบ; PROGRESS สถานะ/ตาราง "รอผู้ใช้"/ของจริง ตรงกับที่ตรวจบน prod
- `2026-11-09` `docs/user-guide.md`: คู่มือการใช้งานแยกตามบทบาท (บุคคลทั่วไป, สมัคร/เข้าสู่ระบบ, ผู้เรียน/ครู, ผู้มีสิทธิ์ออกใบรับรอง, ผู้ดูแลสถาบัน, เจ้าหน้าที่ระบบ) จากภาพหน้าจอและข้อความจริงในหน้าเว็บ + รายการที่ MVP ยังไม่มี; merge #30
- `2026-11-07` `docs/test-results.md`: ผลจริงทุกชุด (API 284, เว็บ 142, pgTAP 143, contract 32 + coverage 100/98.08%, Playwright 13 = 614 ผ่านหมด), gas เดี่ยว vs ชุด, การทดลองไฟล์ที่ถูกแก้, กราฟ `docs/diagrams/07–09`; script `pnpm -C apps/api bench:verify <id> 100` ให้ผู้ใช้วัดเวลาตอบบน prod; merge #29
- `2026-11-07` ไดอะแกรมสำหรับเล่ม `docs/diagrams.md` (Mermaid): ER ข้อมูลหลัก + ตารางการทำงาน จาก schema จริง 0001–0009, sequence ออกใบ / ตรวจจากลิงก์ / ตรวจจากไฟล์ (D-035) / เพิกถอน จากโค้ดจริง; PNG 2x + SVG ใน `docs/diagrams/` (`bash scripts/render-diagrams.sh`); merge #28
- `2026-11-06` W5 E5: ภาพหน้าจอ 34 ภาพทุกบทบาท (เดสก์ท็อป + มือถือ) `docs/screenshots/` + `e2e/screenshots.spec.ts`; ตาราง Phase ตรงของจริง (🟡 = MVP เสร็จ รอยืนยัน checkpoint); merge #27; ข้อมูลเดโมเลิกใช้คำ "เกียรติบัตร"
- `2026-10-28` D-035 ตรวจสอบไฟล์ที่ถูกแก้: API `{ doc_hashes, ids }` + `chain.doc_hash`, QR ระดับ H 120pt + quiet zone (ใบใหม่), เว็บ `features/public/verify/` (intake ZIP, hash, QR, pdf.js legacy, เทียบข้อความ+ภาพ, ระดับผล 4 แบบ ไม่มี ✅), demo original `public/demo/certificate.pdf`, Playwright 12 กรณี + การทดลอง 28 กรณี (ใบปลอม 8/8), merge #26 (W4 D2)
- `2026-10-27` W4 D2: migration 0009 (`confirmed_profile_id`, trigger ผูกใบเมื่อยืนยันอีเมล, `cert_owner_status`), `notify.ts` + `mailer.ts` + `emails.ts` (ในแอป + อีเมล Resend) ต่อเข้า issue/retry/revoke/approve/reconcile, แก้ช่องโหว่จับคู่ผู้รับกับบัญชีที่ยังไม่ยืนยัน, D-034
- `2026-10-22` แก้ผล `/impeccable audit` (P1+P2): line-height ไทย 1.65 ที่ token `text-*`, placeholder 6.85:1, skip link ทุกหน้า public (header ย้ายออกจาก `<main>`), ตารางเลื่อนด้วยคีย์บอร์ดได้ + caption/scope, มือถือพับเมนูรองเป็น "เมนูเพิ่มเติม", lazy-load หน้าสถาบัน/แอดมิน (entry 810 → 513 KB)
- `2026-10-22` W5 E1: Playwright `apps/web/e2e/core-flow.spec.ts` (ออกใบ → ผู้เรียนเห็น → verify ✅ → เพิกถอน → verify ❌ บนโหมดเดโม) + CI job `e2e`; E4: `docs/demo-script.md` (เตรียมงาน, สคริปต์ 10 นาที, แผนสำรอง)
- `2026-10-22` W5 E2: ตารางด่านความปลอดภัย `docs/security-tests.md`; test ใหม่ — ทุก API route ที่ต้อง login ตอบ 401 + schema ปฏิเสธ `status`/`role` (`routes.test.ts`), `scrub.test.ts`, pgTAP A อ่าน/แก้ใบรับรองและผลงานของ B ไม่ได้ (`0009_cross_user_read`)
- `2026-10-21` pg_cron + pg_net เปิดแล้ว, job `reconcile-txs` ทุก 2 นาที (secret ใน Vault) — API ตอบ 200; merge PR #21 (security headers) ตรวจบน prod ครบ 6 headers ทุก route ไม่มี CSP violation
- `2026-10-21` Turnstile: key ใน `.env` + Vercel ทั้งสอง project, widget ขึ้นบนเว็บ prod, เปิด CAPTCHA ใน Supabase แล้ว (login ไม่มี token → `captcha_failed`; login จริง + `test-otp` ยังใช้ได้); security headers ของเว็บ (CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP) — ทดสอบกับ build จริงแล้วไม่มี CSP violation
- `2026-10-21` D-033: เอา `ipfsCid` ออกจาก storage → issue 800,668 → 470,362 gas (−41%), deploy contract ใหม่ `0xFbcE…25e2`, ลบข้อมูล e2e รุ่นแรก, `demo:e2e` ผ่านอีกรอบ (revoke ต้องพึ่ง reconcile)
- `2026-10-21` หาสาเหตุ gas Sepolia สูง: slot ใหม่ ≈ 110,946 gas (hardhat 22,100) จาก hardfork ที่ใหม่กว่า `osaka`
- `2026-10-21` `PINATA_JWT` ใช้ได้ (สิทธิ์ `pinFileToIPFS` อย่างเดียว) + `demo:e2e` บน Sepolia ผ่านครบ approve → issue → verify ✅ → revoke → verify ❌; ตาราง gas จริงใน `docs/contract.md`
- `2026-10-21` ยืนยัน migration 0001–0008 บน Supabase จริงครบ (`search_public_profiles` ใช้ได้, `search_public` ถูก drop, anon อ่าน `owner_id` ไม่ได้)
- `2026-10-21` deploy `CertificateRegistry` บน Sepolia + `init-chain` (next_nonce 1), ส่งค่าเชนขึ้น Vercel `certchain-api` และ `VITE_CONTRACT_ADDRESS` ขึ้น `certchain-web`
- `2026-10-21` merge PR #18 → production ของ `certchain-api` / `certchain-web` build จาก `main` แล้ว
- `2026-10-21` deploy API ขึ้น Vercel `certchain-api` (tsconfig `module: CommonJS` เพราะ Vercel โหลดไฟล์ ESM ไม่ได้), เว็บชี้ `VITE_API_URL` แล้ว login บน production ใช้ได้
- `2026-10-21` บัญชีทดสอบทุก role บน Supabase จริง (`docs/test-accounts.md`) + `POST /api/test-otp` ข้ามรหัสยืนยันสำหรับ `@certchain.test` (D-032)

- `2026-10-21` merge PR #16 (W4 D1 + vite 8.3.4); ย้ายจาก PR #15: migration 0008 (anon ไม่เห็น `owner_id`/`wallet_address`, `search_public_profiles`, drop `search_public`), หน้าแรก directory, `/search`, `/org/:id`, D-031
- `2026-10-20` W4 D1: migration 0007 `search_public`, API `public-portfolio`, หน้า `/verify` `/verify/:id` `/p/:slug` + ค้นหาหน้าแรก + แอดมินอนุมัติ/ไม่อนุมัติ/ระงับสถาบัน, แก้ `/verify/:id` ส่ง token Turnstile ว่าง, merge PR #12–#14, D-030
- `2026-10-19` ปรับหน้าแรกให้ทันสมัย + motion ด้วย animejs: `StatusSeal` (4 สถานะ, ประทับลง), การ์ดตัวอย่างการตรวจสอบแบบ interactive, ขั้นตอนการทำงาน, `animate-enter` ใน auth/โซน, ปุ่มมี hover/press, D-029
- `2026-10-19` Supabase จริง: link, push 0001–0002, seed super_admin, ตั้งค่า Auth + SMTP (Resend) + email templates; merge PR #4–#10 (แก้ test 0005 ที่อ้าง `status` กำกวม)
- `2026-10-18` deploy web preview (Vercel `certchain-web`), โหมดเดโม D-028 (เลือกบทบาทแทนเข้าสู่ระบบ, ข้อมูลตัวอย่าง, ปิดเองบน production)
- `2026-10-18` W3 C1: `upload-file` (สแกนในหน่วยความจำ, โควตา 50 MB), migration 0006 (portfolio private + storage policy เจ้าของ, size_bytes, slug CHECK), หน้า ข้อมูลส่วนตัว + ความเป็นส่วนตัว / อัปโหลดผลงาน / แฟ้มสะสมผลงาน, D-027
- `2026-10-17` W3 C2: `register-institution` (migration 0005, SQL transaction), หน้า สถาบันของฉัน / ลงทะเบียนสถาบัน / ข้อมูลสถาบัน / ออกใบรับรอง / ใบรับรองที่ออกแล้ว + เพิกถอน, `useReauth` modal, toast + `<Dialog>`, D-025–D-026
- `2026-10-17` Turnstile token ใน signUp / ส่งรหัสทางอีเมล / ส่งซ้ำ ผ่าน `lib/captcha` + `<CaptchaWidget />`
- `2026-10-16` W3 C3: `POST /api/login` (นับ login ผิด 5 ครั้ง/15 นาที ต่อ IP+อีเมล → 429, บันทึก `login_events`), migration 0004, widget Turnstile, D-024
- `2026-10-16` push W2 + เปิด PR #7 (stacked บน #6), สร้าง `.env` ที่ root, เริ่มแผน W3 C3
- `2026-10-14` แผน + โค้ด W2: สถาบัน/ออก/เพิกถอน/ตรวจสอบใบรับรองบนเชน, D-020–D-023, ใช้ pdfkit แทน pdf-lib (วรรณยุกต์ไทยซ้อนกัน), สคริปต์ `demo:e2e`
- `2026-10-13` spec MVP ถึง 16 พ.ย. (D-018) + แผน W1
- `2026-10-13` Security hardening (0003): ล็อกคอลัมน์สถาบัน, `can_issue` ต้อง approved, default privileges, gitleaks + audit gate + pre-commit, D-013–D-017
- `2026-10-13` Phase 1 Task 1–11: migration 0001/0002 + pgTAP, seed, auth (สมัคร 5 ขั้น, เข้าสู่ระบบ + รหัสยืนยัน 6 หลัก), guards, layout 3 โซน, D-010–D-012
- `2026-09-30` ย้ายเอกสารเข้า repo, บันทึก DECISIONS (9 ข้อ + D-001–D-008), เริ่ม Phase 0
- `YYYY-MM-DD` เริ่มโปรเจกต์ — สร้างเอกสาร PROJECT_PLAN / WORKFLOW / CLAUDE / PROGRESS
