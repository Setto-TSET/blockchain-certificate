# R0 — ภาพ before + Lighthouse (2026-12-10)

ค่าตั้งต้นก่อน redesign ขัด Positivus (D-061, แผน `docs/superpowers/plans/2026-12-10-positivus-polish.md`) — ใช้เทียบกับชุด after ใน R6 และใช้ในเล่มบท 4

## ภาพหน้าจอ

- 81 ภาพ: 41 ภาพที่จอคอม 1366px + 40 ภาพที่มือถือ 390px (ภาพ `31-issuer-issue-filled` เป็นภาพหลังกรอกฟอร์ม มีแค่ขนาดจอคอม) ใช้ข้อมูลตัวอย่างจากโหมดเดโม (D-028) โค้ดคือ `main` @ `18f7582` (beta 0.0.0.8)
- ชื่อไฟล์: `NN-<บทบาท>-<หน้า>[-mobile].jpg` — 0x/1x public+auth, 2x บุคคล, 3x ผู้มีสิทธิ์ออก, 4x ผู้ดูแลสถาบัน, 5x เจ้าหน้าที่ระบบ
- ไม่มีภาพ: `/admin/admins`, `/admin/system` (บัญชีเดโมไม่ใช่ super_admin), `/login/otp` (ต้องมี session รอ OTP), `/s/:token`, `/join/:code` (เดโมไม่มี token)

ถ่ายใหม่ (ชุด after ให้เปลี่ยนโฟลเดอร์):

```bash
RUN_SCREENSHOTS=1 SCREENSHOT_DIR=docs/redesign/before SCREENSHOT_ALL=1 PW_CHANNEL=chrome pnpm -C apps/web exec playwright test e2e/screenshots.spec.ts
```

## Lighthouse (มือถือ, prod `blockchain-certificate-2lxu.vercel.app`, Lighthouse 12.6.1, วัดครั้งเดียว)

| หน้า | Performance | Accessibility | Best practices | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| `/` | 77 | 100 | 100 | 82 | 4.0 s | 0 |
| `/search` | 70 | 100 | 100 | 82 | 3.6 s | **0.249** |
| `/verify` | 82 | 100 | 100 | 82 | 3.6 s | 0 |
| `/privacy` | 78 | 100 | 100 | 82 | 4.1 s | 0 |

ผลเต็มอยู่ที่ `lighthouse/*.json` (เปิดด้วย https://googlechrome.github.io/lighthouse/viewer/)

## สิ่งที่ต้องแก้ (ยกเข้า wave)

| เรื่อง | wave |
|---|---|
| Performance ต่ำกว่าเกณฑ์ 85 ทุกหน้า (§9), LCP 3.6–4.1 s เกินเป้า 2.5 s | R2 |
| `/search` CLS 0.249 (เป้า < 0.1) — รายการผลค้นหาดันหน้าตอนโหลด | R2 |
| SEO: ไม่มี `meta description`, ไม่มี `robots.txt` | R2 |
| `/verify` ใช้ back/forward cache ไม่ได้ | R2 (ดูสาเหตุก่อน) |
| หน้าว่างเป็นข้อความลอย ๆ ไม่มีปุ่มไปต่อ (เช่น `46-inst-admin-audit`) | R1 `EmptyState` |

## หลัง R2 (วัดในเครื่อง, build โหมดเดโม + `vite preview`, Lighthouse มือถือ)

ค่าในเครื่องไม่มีหน่วงเครือข่ายจริง เทียบกับ prod ตรง ๆ ไม่ได้ — ใช้ดูทิศทาง ค่าบน prod วัดใหม่ใน R6

| หน้า | ก่อน R2 (Perf / SEO / LCP) | หลัง R2 |
|---|---|---|
| `/` | 87 / 82 / 3.2 s | 93 / 100 / 2.6 s |
| `/search` | 85 / 82 / 3.4 s | 94 / 100 / 2.5 s |
| `/verify` | 85 / 82 / 3.3 s | 90 / 100 / 3.0 s |
| `/p/:slug` | 85 / 82 / 3.3 s | 87 / 100 / 3.2 s |

ที่แก้: ฟอนต์ไม่บล็อกการวาดหน้า, หน้าโซนบุคคลและหน้าเข้าสู่ระบบรองแยกเป็น chunk, `meta description` + `robots.txt`, `/search` รอทั้งสองรายการก่อนแสดง (กัน CLS)
ยังเหลือ: `supabase` (58 KB) และ bundle หลัก (~150 KB) โหลดทุกหน้า — LCP ของ `/verify` และ `/p` ยังเกิน 2.5 s
