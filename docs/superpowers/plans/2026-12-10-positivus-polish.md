# แผน Redesign: ขัด Positivus ทุกหน้า (3 บทบาท)

> สถานะ: **ผู้ใช้ยืนยันแล้ว 2026-12-10** (ข้อตัดสินใจ §6 = D-061)
> Branch: `redesign/positivus-polish` (repo หลัก) → แบ่ง PR ตาม wave เข้า `main`
> ฐาน: `main` @ `18f7582` (beta 0.0.0.8)

## 1. เป้าหมาย

เก็บภาษาภาพ Positivus (D-037) ไว้เหมือนเดิม แต่ทำให้ทุกหน้า **สม่ำเสมอ อ่านไทยสบาย และตรงตาม `DESIGN_SYSTEM.md`** — ไม่เปลี่ยนธีม ไม่เปลี่ยนพฤติกรรมระบบ/API

**ล็อกไว้ ห้ามเปลี่ยน:** token สีใน §2 (เขียวมะนาว/ดำ/เทา), Space Grotesk + Noto Sans Thai, มุม 7/14/45px, `shadow-card`, `StatusSeal`, คำตาม `GLOSSARY.md`

**นอกขอบเขต:** ธีมใหม่, dark mode (§6), เปลี่ยน route/API/schema, ฟีเจอร์ใหม่ (เช่น กระดิ่งแจ้งเตือน)

## 2. สิ่งที่เจอจากการตรวจโค้ด (2026-12-10)

36 หน้าใน 5 โซน: public 7, auth 3, me 6, institution 12, admin 8 (รวม ~9,100 บรรทัด `.tsx`)

| ปัญหา | จำนวน | ขัดกับ |
|---|---|---|
| ข้อความ "กำลังโหลด…" แทน skeleton | 19 หน้า (26 จุด) | §6 ข้อ 8, §9.1 |
| `leading-tight/snug/none` (เสี่ยงสระไทยชน) | 27 จุด | §3 ข้อ 1 |
| `text-sm` (14px) — ต้องเช็กว่าเป็น caption จริง | 33 จุด | §3 ข้อ 2 |
| `<table>` เขียนเองแยกหน้า ไม่มีตารางกลาง | 7 หน้า | §5 `DataTable` |
| component ใน §5 ที่ยังไม่มี: `DataTable`, `EmptyState`, `HashText`, `TechDetails`, `FileDropzone`, `ProgressModal`, `CertificateCard` | 7 ตัว | §5 |
| สี hex ตรงใน component | 1 ไฟล์ | §2 |

มีแล้วใช้ต่อ: `StatusSeal`, `CertStatusBadge`, `Wizard`, `Skeleton`, `Img`, `TopProgress`, `PageHeader`, `SectionLabel`, `StatCard`, `Button`, `Dialog`, `ResultDialog`, `TextField`, `ShareBox`, `CertCode`

## 3. Wave (1 wave = 1 PR = 1 เวอร์ชัน beta — ถามเลขก่อน push ทุกครั้ง)

### R0 — ภาพ before + เกณฑ์วัด
- สคริปต์ Playwright ถ่ายทุกหน้า × 375px / 1440px ด้วยข้อมูล seed (`docs/redesign/before/`) — ใช้ในเล่มบท 4 และเทียบ after
- Lighthouse หน้า public (home, search, verify, p, org) เก็บเป็นค่าตั้งต้น
- **ผ่านเมื่อ:** มีภาพครบ 72 ภาพ + ตาราง Lighthouse

### R1 — ฐานร่วม (component + กฎ)
- สร้าง component ที่ขาดเฉพาะที่มีคนใช้ ≥ 2 หน้า: `EmptyState`, `DataTable` (sort, ค้นหา, แบ่งหน้า, เลือกหลายแถว, sticky header, skeleton, empty), `HashText` (ย่อ + คัดลอก), `TechDetails` (พับไว้)
- `FileDropzone` / `ProgressModal` / `CertificateCard`: ทำเมื่อ wave ที่ใช้จริงต้องการเท่านั้น (ไม่สร้างล่วงหน้า)
- เปลี่ยน "กำลังโหลด…" ทั้ง 26 จุดเป็น `SkeletonCards` / `PageLoading`
- ไล่ `leading-*` และ `text-sm` ทั้งหมดให้ตรง §3; แก้ hex 1 จุด
- เพิ่ม test ใน `ui.test.tsx` สำหรับ component ใหม่
- **ผ่านเมื่อ:** `pnpm test` เขียว, grep ไม่เจอ "กำลังโหลด" ในหน้า, ไม่มี `leading-tight` กับข้อความไทย

### R2 — public + auth (กรรมการเห็นก่อน)
- `/verify` ก่อนสุด: ตราประทับเห็นภายใน 1 วินาที, record rail (§4), `TechDetails` สำหรับ hash/CID/tx, `@media print` (§8)
- หน้าแรก, `/search`, `/org`, `/p`, ไฟล์ที่แชร์, หน้านโยบาย, เข้าสู่ระบบ/OTP/ลืมรหัส/สมัคร
- **ผ่านเมื่อ:** ภาพ 375/1440 ไม่มีล้น/ตัดคำผิด, Lighthouse public ≥ 85, คีย์บอร์ดใช้ได้ครบ

### R3 — โซนบุคคล (`/me`)
- มือถือก่อน (§6 ข้อ 2): ปุ่มหลักตรึงล่างจอ, พื้นที่แตะ ≥ 44px, อัปโหลดถ่ายรูปจากกล้อง (`FileDropzone`)
- หน้าหลัก, แฟ้มผลงาน/ตรวจสอบเอกสาร, อัปโหลด, ข้อมูลส่วนตัว, สถาบันของฉัน, ตั้งค่า

### R4 — โซนสถาบัน (ใหญ่สุด ~2,600 บรรทัด)
- ตารางทั้งหมดใช้ `DataTable` + filter อยู่ใน URL (§6 ข้อ 3)
- ออกใบรับรอง: `ProgressModal` บอกขั้นจริง (สร้างไฟล์ → IPFS → บล็อกเชน) + "ปกติใช้เวลา 15–40 วินาที"
- หน้าหลัก, ข้อมูลสถาบัน, ออก/ออกหลายใบ, ที่ออกแล้ว, เพิกถอน, สมาชิก, คำขอเข้าร่วม, แม่แบบ, ประวัติ

### R5 — โซนเจ้าหน้าที่ (`/admin`)
- ตาราง `DataTable` โหมด compact, hash แสดงเต็มได้ (ยกเว้น §6 ข้อ 1)
- หน้าหลัก, สถาบัน, สมาชิก, คำขอยืนยัน, log, คลังไฟล์, เจ้าหน้าที่, ตั้งค่าระบบ

### R6 — ปิดงาน
- ตรวจ a11y ทั้งระบบ (focus trap, `Esc`, `aria-describedby`, reduced motion), ภาพ after 72 ภาพ, Lighthouse เทียบ R0
- อัปเดต `DESIGN_SYSTEM.md` (§5 รายการ component จริง, §4 ความหนาแน่นตาม D-061), `THESIS_MAP.md`, `PROGRESS.md`

## 4. วิธีทำงานแต่ละหน้า
ตาม `DESIGN_SYSTEM.md` §10: ประโยคหน้าที่ → ลำดับข้อมูล → ใช้ component ที่มี → เขียนคำตาม `GLOSSARY.md` → เปิดดูจริง 375/1440 (dev local) → ตัดของเกิน 1 อย่าง

## 5. ความเสี่ยง
| ความเสี่ยง | กันอย่างไร |
|---|---|
| e2e Playwright พังเพราะ selector/ข้อความเปลี่ยน | รัน `pnpm test` + e2e ทุก wave, แก้ test ใน PR เดียวกัน |
| ภาพหน้าจอในเล่มไม่ตรงของจริง | ถ่าย after ใน R6 แล้วแทนทั้งชุด |
| เปลี่ยนเยอะเกินจน review ไม่ไหว | 1 wave = 1 PR, ไม่ปน logic |
| `DataTable` บวมเกินใช้ | ทำแค่ฟีเจอร์ที่ 7 ตารางจริงใช้ |

## 6. ข้อตัดสินใจของผู้ใช้ (2026-12-10, D-061)
1. Dark mode — **ไม่ทำ** ในรอบนี้
2. ความหนาแน่น — **compact ตายตัวที่โซน admin/สถาบัน**, ไม่ทำปุ่มสลับ
3. หน้าที่ Figma ไม่มีแบบ (ตาราง, wizard, admin) — **Claude ออกแบบเองตาม token ได้เลย**
4. ไม่มีเดโม แต่ต้อง **ส่งที่ปรึกษาตรวจก่อน 17 ธ.ค. 2569**

## 7. ตารางเวลา (ส่งที่ปรึกษา 17 ธ.ค.)

| วัน | งาน | merge + deploy |
|---|---|---|
| 10 ธ.ค. | R0 ภาพ before + Lighthouse | — (เก็บใน docs) |
| 11 ธ.ค. | R1 ฐานร่วม | ✅ |
| 12 ธ.ค. | R2 public + auth | ✅ |
| 13 ธ.ค. | R3 บุคคล | ✅ |
| 14–15 ธ.ค. | R4 สถาบัน | ✅ |
| 16 ธ.ค. | R5 admin + R6 ปิดงาน | ✅ ส่งลิงก์ prod ให้ที่ปรึกษา |

**ถ้าช้า:** ตัด R5 (หน้า admin ที่ปรึกษาเห็นน้อยสุด) ไปหลัง 17 ธ.ค. — R0–R4 + ภาพ after ต้องเสร็จก่อนเสมอ ทุก wave ที่ merge แล้วใช้งานได้จริง ไม่มีสภาพ "ครึ่งทาง" บน prod
