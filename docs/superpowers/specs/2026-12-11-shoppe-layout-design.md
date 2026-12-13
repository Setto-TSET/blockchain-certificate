# Shoppe layout — design spec (D-064)

- **วันที่:** 2026-12-11
- **สถานะ:** รอผู้ใช้อ่าน spec
- **Branch:** `redesign/shoppe-layout` (ไม่ merge ขึ้น prod ก่อน 17 ธ.ค. 2026 — อาจารย์ที่ปรึกษาเห็นแบบ Positivus 0.0.0.10)
- **Reference:** Figma community "Shoppe – eCommerce Clothing Fashion Store" (`QWlOM5NOhlBKarF7JIN27S`) frame `02 Create Account`, `13 Profile`, `15 Shop`, `19 Live`, `20 Story + Dots`

## 1. ขอบเขต

เอา **layout** จาก Shoppe มาใช้ 4 หน้า; **สี ฟอนต์ ขอบดำ เงาทึบ ตราประทับสถานะ คงตาม Positivus (D-037, D-061)** ไม่แตะ token ใน `DESIGN_SYSTEM.md` §2

| หน้า | route | Shoppe frame |
|---|---|---|
| หน้าแรก | `/` | 20 Story + Dots, 13 Profile (Recently viewed) |
| ค้นหา | `/search` | 15 Shop |
| สมัคร / เข้าสู่ระบบ | `/register`, `/login`, `/admin/login`, `/login/forgot`, `/login/otp` (ทุกหน้าที่ใช้ `AuthCard`) | 02 Create Account, 03 Login |
| แฟ้มสาธารณะ | `/p/:slug` | 13 Profile |

**นอกขอบเขต:** โซนหลังเข้าสู่ระบบ (`/me/*`, `/institution/*`, `/admin/*`), หน้าตรวจสอบ, หน้าสถาบัน `/org/:id`, เปลี่ยนสี/ฟอนต์, dark mode, carousel เลื่อนเอง (autoplay), วงกลมเลือกรูปโปรไฟล์ตอนสมัคร (ยังไม่มีบัญชี อัปโหลด Storage ไม่ได้ — เพิ่มรูปที่ `/me/profile` เหมือนเดิม)

## 2. Component กลางใหม่ (`apps/web/src/components/ui/`)

### 2.1 `Carousel`
- **ทำอะไร:** แถวการ์ดเลื่อนแนวนอน 1 แถว + จุดบอกหน้า + ปุ่มก่อนหน้า/ถัดไป
- **ทำด้วย:** CSS `scroll-snap-type: x mandatory` + `overflow-x: auto` (ไม่เพิ่ม dependency); หน้าปัจจุบันคำนวณจาก `scrollLeft / clientWidth` ใน `scroll` event (throttle ด้วย `requestAnimationFrame`)
- **API:** `<Carousel label="แฟ้มสะสมผลงานแนะนำ" items={…} renderItem={…} />` — `perView` ตาม breakpoint ด้วย class (มือถือ 1.15 ใบ = เห็นขอบใบถัดไป, `md` 2.5, `lg` 3.5); จำนวนหน้า = `ceil(scrollWidth / clientWidth)`
- **ปุ่ม:** ก่อนหน้า/ถัดไป ขนาด ≥44px, `aria-label` "เลื่อนไปก่อนหน้า"/"เลื่อนไปถัดไป", ปิด (`disabled`) เมื่อสุดทาง; แสดงทุกขนาดจอ (จอสัมผัสก็ต้องมีทางเลือกนอกจากปัด)
- **จุดบอกหน้า:** ปุ่มกดได้ (ไปหน้านั้น), จุดปัจจุบันยาวกว่า (pill) + `aria-current="true"`; ไม่พึ่งสีอย่างเดียว (ความยาวต่าง)
- **a11y:** container `role="region"` + `aria-roledescription="carousel"` + `aria-label`; แต่ละใบ `role="group"` `aria-roledescription="slide"` `aria-label="2 จาก 5"`; live region สุภาพ (`aria-live="polite"`) ประกาศ "หน้า 2 จาก 5" เมื่อเปลี่ยนด้วยปุ่ม/จุด; คีย์ ←/→ เมื่อโฟกัสอยู่ใน track เลื่อนทีละหน้า
- **Motion:** `scroll-behavior: smooth` เฉพาะเมื่อไม่ `prefers-reduced-motion`
- **ว่าง/ใบเดียว:** 0 ใบ = ไม่แสดง (ผู้เรียกแสดงข้อความว่างเอง); หน้าเดียว = ซ่อนปุ่มและจุด

### 2.2 `AvatarRail`
- **ทำอะไร:** แถวรูปวงกลมเลื่อนแนวนอน (แบบ Recently viewed) แต่ละอันเป็นลิงก์: วงกลม `size-20 md:size-24` ขอบดำ + ชื่อใต้รูป 2 บรรทัด `line-clamp-2` ความกว้างคงที่
- **ทำด้วย:** `<ul>` `overflow-x-auto` `snap-x` ไม่มีปุ่ม/จุด (รายการสั้น เลื่อนนิ้ว/trackpad/Tab ได้) — โฟกัสคีย์บอร์ดต้องเห็นวงแหวนรอบวงกลม
- **รูปไม่มี:** ใช้ `NavIcon` (สถาบัน) หรืออักษรแรกของชื่อบนพื้น `surface` (บุคคล) — reuse `ProfileCover`/`Img` ที่มีอยู่

### 2.3 `PillTabs`
- **ทำอะไร:** ปุ่มแคปซูลสลับหมวด ใช้ในหน้าค้นหา
- **ทำด้วย:** `role="tablist"` + ปุ่ม `role="tab"` `aria-selected`; ค่าเก็บใน URL `?tab=people|institutions` (deep link, ปุ่มย้อนกลับใช้ได้); ลูกศรซ้าย/ขวาย้ายโฟกัส
- **รูปทรง:** `rounded-full` ขอบดำ; ที่เลือกอยู่ = พื้น `brand` (เขียวมะนาว) — มุม `rounded-full` ใช้ได้เพราะ token มี 45px อยู่แล้ว

## 3. แต่ละหน้า

### 3.1 หน้าแรก `/` (`features/public/HomePage.tsx`)
- hero + `VerifyDemo` + "ทำงานอย่างไร" + CTA: **คงเดิม**
- "แฟ้มสะสมผลงานแนะนำ": `CardGrid` → `Carousel` ของ `PersonCard` (การ์ดรูป 4:5 เดิม); แสดงสูงสุด 12 ใบ (เพิ่มจาก `PREVIEW = 8` เพราะ carousel ไม่กินพื้นที่แนวตั้ง) + ลิงก์ "ดูทั้งหมด" ไป `/search?tab=people`; กติกาซ่อนเมื่อว่าง (review #4) คงเดิม
- "สถาบันที่เข้าร่วม": `CardGrid wide` → `AvatarRail` โลโก้วงกลม + ชื่อ; ลิงก์ "ดูทั้งหมด" ไป `/search?tab=institutions`
- loading: skeleton วงกลม/การ์ดในรูปทรงเดียวกัน (กัน CLS); error: ข้อความเดิมของ `CardGrid`

### 3.2 ค้นหา `/search` (`features/public/SearchPage.tsx`)
- `SearchBox` บนสุด → `PillTabs` "บุคคล (n) / สถาบัน (n)" (นับเฉพาะเมื่อมีคำค้น — กติกาจาก review #11 คงเดิม)
- tab บุคคล: กริด `PersonCard` `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` gap 16/24px
- tab สถาบัน: กริดการ์ดโลโก้มุมมน (โลโก้บนพื้น `surface` สี่เหลี่ยม 1:1 + ชื่อ + ที่อยู่ 1 บรรทัด) `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`
- ค่าเริ่มต้น: tab ที่มีผล ถ้ามีทั้งคู่ = บุคคล; สถานะ "กำลังค้นหา…" + คำแนะนำเมื่อไม่พบ (review #10, #11) ย้ายไปอยู่ใต้ tab ที่เลือก

### 3.3 สมัคร / เข้าสู่ระบบ (`features/auth/AuthCard.tsx` + หน้าที่ใช้)
- เลิกแบบ 2 คอลัมน์ ฟอร์มซ้าย-ภาพขวา; `AuthCard` เหลือคอลัมน์เดียว กว้างสุด `max-w-md` กลาง modal/หน้า
- หัวข้อ `h1` ตัวใหญ่ (`text-[2.5rem] md:text-[3rem]`, ตัดบรรทัดด้วยมือเหมือนหน้าแรก) ชิดซ้ายบน + บรรทัดรอง (`lead`)
- ก้อนรูปทรงอิสระ (blob SVG) สี `brand` มุมขวาบน + ก้อนเล็ก `surface` มุมซ้ายล่าง — `aria-hidden`, ไม่ทับช่องกรอก (อยู่หลัง `z-0`, ฟอร์ม `z-10`)
- ช่องกรอก: `rounded-full` สูง ≥48px พื้น `surface` ขอบดำ 1px; label ยังแสดง (ห้ามใช้ placeholder แทน label); error ใต้ช่องเหมือนเดิม (`FormError`)
- ปุ่มหลัก: เต็มความกว้าง `rounded-full` สูง 56px พื้น `ink`; ใต้ปุ่ม: ลิงก์ข้อความ "ยกเลิก" (กลับหน้าก่อน) และลิงก์สลับ "มีบัญชีอยู่แล้ว →" / "ยังไม่มีบัญชี →"
- Wizard สมัคร (`registerSteps`) ใช้โครงเดียวกัน — ตัวบอกขั้นเป็นจุดแบบ carousel (reuse สไตล์จุดของ `Carousel`)
- `RolePicker` (login): การ์ดเลือกบทบาทเป็นแถวแคปซูลแทนการ์ดสูง; `aria-label`/`aria-describedby` จาก review #17 คงไว้
- ข้อความทุกตัวคงเดิม (ไม่เปลี่ยนคำ — `GLOSSARY.md`)

### 3.4 แฟ้มสาธารณะ `/p/:slug` (`features/public/PublicPortfolioPage.tsx`)
- ส่วนหัว: รูปวงกลม `size-28 md:size-36` ขอบดำ + ชื่อ `h1` ตัวใหญ่ + ตรา "ผ่านการยืนยัน" (ถ้ามี) + แถวแคปซูล: ระดับการศึกษา · สถาบัน/ตำแหน่ง · ทักษะ (สูงสุด 6)
- "เกียรติบัตร": `Carousel` ของการ์ดเกียรติบัตร (ภาพตัวอย่าง/ชื่อกิจกรรม/สถาบัน/`StatusSeal`) — ถ้า ≤ 2 ใบ แสดงเป็นกริดแทน
  - **ที่ทำจริง (W4):** การ์ดไม่มีภาพตัวอย่างและ `StatusSeal` เพราะ API แฟ้มสาธารณะไม่ส่งภาพ/สถานะ — แสดงชื่อกิจกรรม/สถาบัน/วันที่ + ลิงก์ "ตรวจสอบเกียรติบัตร" แทน
- "ผลงาน": กริด 2/3 คอลัมน์ การ์ดมุมมน
- ไม่พบ/ปิดแฟ้ม: หน้าเดิม

## 4. ข้อมูล
ไม่มี API/migration ใหม่ ใช้ `listInstitutions`, `searchPeople`, ข้อมูลแฟ้มเดิม; demo mode ใช้ข้อมูลเดิม

## 5. ทดสอบ
- **Vitest ใหม่:** `Carousel.test.tsx` — แสดงจุดเท่าจำนวนหน้า, กดถัดไปเรียก `scrollTo`, ปุ่มปิดที่สุดทาง, ←/→ เปลี่ยนหน้า, ประกาศ "หน้า x จาก y", ไม่แสดงปุ่มเมื่อหน้าเดียว (mock `scrollWidth`/`clientWidth` ใน jsdom); `PillTabs` — `?tab=` sync, `aria-selected`
- **แก้ test เดิมที่กระทบ:** `public.test.tsx`, `SearchPage`, `LoginPage.test.tsx`, `RegisterPage.test.tsx`, auth tests ที่หา element ตามโครงเดิม
- **Playwright:** e2e เดิมต้องผ่าน (ปรับ selector ถ้าจำเป็น); `screenshots.spec.ts` ถ่ายใหม่ → before/after ใน `docs/redesign/shoppe/`
- **ตรวจมือ (demo mode, 375 / 768 / 1280px):** ไม่มีเลื่อนแนวนอนทั้งหน้า, โฟกัสคีย์บอร์ดเห็น, reduced-motion ไม่มี smooth scroll, ตัวอักษร ≥16px, line-height ไทย ≥1.65

## 6. ส่งงาน (1 wave = 1 PR เข้า `redesign/shoppe-layout`; รวมเข้า `main` หลัง 17 ธ.ค. เมื่อผู้ใช้สั่ง)
1. **W1** `Carousel` + `AvatarRail` + หน้าแรก
2. **W2** `PillTabs` + หน้าค้นหา
3. **W3** `AuthCard` + login/register/forgot/otp
4. **W4** หน้าแฟ้ม `/p/:slug`
5. ปิดงาน: D-064 ใน `DECISIONS.md`, `DESIGN_SYSTEM.md` เพิ่มหัวข้อ layout Shoppe + component ใหม่, `PROGRESS.md`, `THESIS_MAP.md` (ภาพก่อน/หลัง), ถามเวอร์ชันก่อนปล่อย (`VERSIONING.md`)

## 7. ความเสี่ยง
- **ภาพในเล่ม:** รูปหน้าแรก ค้นหา เข้าสู่ระบบ แฟ้ม ต้องถ่ายใหม่ — ทำหลัง merge
- **scroll-snap ใน jsdom:** ไม่มี layout จริง → test ใช้ค่า mock; พฤติกรรมจริงตรวจด้วย Playwright/มือ
- **Positivus + Shoppe ปนกัน:** หน้าในโซนหลังเข้าสู่ระบบยังเป็น layout เดิม — ยอมรับได้เพราะสีและ component กลางเหมือนกัน
