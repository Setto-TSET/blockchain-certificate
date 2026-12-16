# แบบเกียรติบัตรของสถาบัน (D-068) — Design

สถานะ: ผู้ใช้อนุมัติแบบ 2026-12-16 • แผนลงมือ: `docs/superpowers/plans/2026-12-15-custom-certificate-background.md` (ดูหัวข้อ "ปรับปรุง 2026-12-16")

## เป้าหมาย
ในงานออกเกียรติบัตรหลายใบ ผู้ออกเกียรติบัตรอัปโหลดแบบเกียรติบัตรเปล่า (ยังไม่มีชื่อ) 1 ไฟล์ คลิกวางตำแหน่งชื่อผู้รับ แล้วระบบพิมพ์ชื่อของแต่ละคนลงบนแบบ ออกเป็นเกียรติบัตรบนบล็อกเชนตามขั้นตอนเดิม

## การส่งถึงผู้รับ (ตกลง: ใช้ทางเดิม)
ไม่มีกลไกส่งใหม่ ผู้ออกติ๊กเลือกสมาชิกสถาบัน (D-059) → ตอนออก ระบบผูกอีเมลกับบัญชีที่ยืนยันแล้ว (`confirmed_profile_id`) → เกียรติบัตรเข้าแฟ้มสะสมผลงานของสมาชิก + แจ้งเตือนในแอป/อีเมล (§11.3) ผู้รับที่ไม่มีบัญชี = `unclaimed` + อีเมลลิงก์ เหมือนแม่แบบสำเร็จรูปทุกประการ

## ขอบเขต
- ทำ: งานออกเกียรติบัตรหลายใบเท่านั้น
- ไม่ทำ: หน้าออกทีละใบ, บันทึกแบบเป็นค่าเริ่มต้นสถาบัน, เลือกตำแหน่งคิวอาร์, พิมพ์ฟิลด์อื่นนอกจากชื่อ, รับ PDF เป็นพื้นหลัง

## ส่วนประกอบ
| หน่วย | หน้าที่ | สถานะ |
|---|---|---|
| `apps/api/src/lib/customCert.ts` | `customSchema`, `backgroundOwned`, `renderCustomCertificate`, `renderAny` (เลือกตัววาดจาก `metadata.custom`) | ต้นแบบทดสอบแล้ว (+ `renderAny`) |
| `images.ts` / `upload-image` | `kind: "cert_background"` ผู้ออกหรือผู้ดูแลสถาบันอัปโหลดได้ ≤ 1 MB เก็บ `public-images/institutions/<id>/backgrounds/<uuid>` ไม่ลบ ไม่แทนที่ | แก้ |
| `issue.ts` / `preview.ts` | รับ `custom` (ไม่บังคับ) ตรวจว่าเป็นภาพของสถาบันนี้ เก็บ `{ custom }` ใน `metadata` | แก้ |
| routes issue / retry / review-file / preview | ส่ง `renderAny` แทน `renderCertificate` | แก้ 1 บรรทัด/ไฟล์ |
| `render.ts` | **ไม่แตะ** ใบเดิมได้ไฟล์เดิมทุก byte | — |
| เว็บ `CustomTemplateField` | อัปโหลด + คลิก/ลูกศรวางชื่อ + ขนาด + สี | ต้นแบบทดสอบแล้ว |
| เว็บ `BatchIssuePage` | ขั้น ① เลือก แม่แบบสำเร็จรูป / แบบเกียรติบัตรของสถาบัน; ขั้น ③ ตัวอย่างใช้ `custom`; ขั้น ④ ส่ง `custom` ทุกใบ | แก้ |

## ข้อมูล
`custom = { background_url, name_x, name_y (0.05–0.95 สัดส่วนหน้า; x = กึ่งกลางชื่อ, y = เส้นฐานจากขอบบน), name_size (16–72 จำนวนเต็ม), name_color (#rrggbb) }` เก็บใน `certificates.metadata` (jsonb เดิม ไม่มี migration)

## ความผิดพลาด
- ภาพไม่ใช่ของสถาบันนี้ / path แปลก → 400 `invalid_input`
- ภาพเกิน 1 MB → 413 `background_too_large`
- ดึงภาพไม่ได้ตอนสร้างไฟล์ → โยน error → ใบนั้น `failed` (ลองใหม่ได้) ไม่มีวันวาดหน้าเปล่าลงเชน
- ขั้น ① เลือกแบบของสถาบันแต่ยังไม่อัปโหลด → `batch_background_missing`

## ทดสอบ
- unit: `customCert.test.ts` (มีแล้ว) + `renderAny`, images (cert_background), issue/preview (custom + ownership), `toIssueInput`, `CustomTemplateField` (มีแล้ว), BatchIssuePage (ต้องอัปโหลดก่อนไปขั้น ②)
- test เดิมทั้งหมดต้องผ่านโดยไม่แก้
- มือ: หน้าทดลอง `custom-lab.html` + local เท่านั้น ห้ามส่ง tx บน production

## ความเสี่ยง
ทุก PDF ฝังภาพพื้นหลัง (≤ 1 MB) → 50 ใบ ≈ 50 MB ใน Storage (ฟรี 1 GB) + Pinata; ภาพที่อัปโหลดแล้วไม่ใช้จะค้าง (ยังไม่มีงานเก็บกวาด)
