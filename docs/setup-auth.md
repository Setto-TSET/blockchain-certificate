# ตั้งค่า Supabase Auth บนโปรเจกต์จริง (👤 ทำใน Dashboard)

> local ใช้ค่าจาก `supabase/config.toml` อยู่แล้ว ไฟล์นี้สำหรับโปรเจกต์ `blockchain-certificate` (ref `pnynjlyxlzsauinsqiog`) บน supabase.com ให้ค่าตรงกับ local

## Authentication → Sign In / Providers → Email
- [ ] Confirm email: **เปิด**
- [ ] Email OTP Length: **6**, Email OTP Expiration: **600** วินาที
- [ ] Minimum password length: **8**, Password requirements: **Letters and digits**

## Authentication → URL Configuration
- [ ] Site URL: URL ของ `certchain-web` บน Vercel
- [ ] Redirect URLs: เพิ่ม `http://localhost:5173`

## Authentication → Emails → SMTP Settings (Gmail, D-036)
ใช้ Gmail แทน Resend ตั้งแต่ 2026-11-13 เพราะยังไม่มีโดเมน และ `onboarding@resend.dev` ส่งได้เฉพาะอีเมลเจ้าของบัญชี Resend จึงส่งรหัสยืนยันให้ผู้ใช้คนอื่นไม่ได้
- [ ] Enable custom SMTP
- [ ] Sender email: อีเมล Gmail ที่ใช้ส่ง · Sender name: `CertChain`
- [ ] Host `smtp.gmail.com` · Port `465` · **Username: อีเมล Gmail เดียวกัน** (ไม่ใช่ชื่อ host — เคยทำให้สมัครไม่ได้, ดู TROUBLESHOOTING) · Password: App Password 16 ตัวของบัญชีนั้น (ต้องเปิดการยืนยันแบบ 2 ขั้นตอนก่อน; ไม่ใช่รหัสผ่าน Gmail ปกติ)
- [ ] Minimum interval between emails: 60 วินาที (ค่าเดิม)
- ข้อจำกัด: Gmail ส่งได้ราว 500 ฉบับต่อวัน พอสำหรับเดโมและการทดสอบ เมื่อมีโดเมนแล้วค่อยย้ายกลับไป Resend (host `smtp.resend.com`, port `465`, user `resend`, password = `RESEND_API_KEY`, sender = `EMAIL_FROM`)
- อีเมลแจ้งเตือนเรื่องใบรับรอง (`apps/api` → Resend HTTP API) ไม่ได้ผ่าน SMTP นี้ ยังใช้ `RESEND_API_KEY` + `EMAIL_FROM` บน Vercel `certchain-api`

## Authentication → Emails → Templates (คัดลอกทั้งไฟล์ไปวาง)
| Template | Subject | เนื้อหา |
|---|---|---|
| Confirm signup | รหัสยืนยัน 6 หลักสำหรับสมัครใช้งาน CertChain | `supabase/templates/confirmation.html` |
| Magic Link | รหัสยืนยัน 6 หลักสำหรับเข้าสู่ระบบ CertChain | `supabase/templates/magic_link.html` |
| Reauthentication | รหัสยืนยันตัวตนสำหรับทำรายการสำคัญใน CertChain | `supabase/templates/reauthentication.html` |

- [ ] **Reset Password** (D-038): Subject `รหัสยืนยันสำหรับตั้งรหัสผ่านใหม่ CertChain`, เนื้อหา = `supabase/templates/recovery.html` (ต้องมี `{{ .Token }}` ไม่ใช่ลิงก์ เพราะหน้า ลืมรหัสผ่าน ให้กรอกรหัส 6 หลัก)

## Authentication → Attack Protection (หรือ Bot and Abuse Protection)
- [x] เปิด **Enable CAPTCHA protection** → Provider **Turnstile** → ใส่ Secret Key เดียวกับ `TURNSTILE_SECRET_KEY`
  - จำเป็น: ทาง login ผ่าน `/api/login` นับครั้งที่ผิดได้ แต่ anon key เป็นค่าสาธารณะ ใครก็เรียก Supabase ตรงได้ CAPTCHA คือสิ่งที่กันทางนั้น (D-024)
  - เว็บต้องมี `VITE_TURNSTILE_SITE_KEY` ไม่งั้น Supabase ปฏิเสธ (`captcha_failed`)
  - Supabase บังคับ token กับทุกคำขอ auth (สมัคร, เข้าสู่ระบบ, ส่งรหัสทางอีเมล, ส่งรหัสซ้ำ) — `authService` ขอ token จาก `lib/captcha` ทุกครั้ง และทุกหน้าที่เรียกต้องวาง `<CaptchaWidget />` (มีแล้วใน `AuthCard` และ `RegisterPage`)
  - modal ยืนยันตัวตนอีกครั้ง (`useReauth`, D-021) วาง `<CaptchaWidget />` ไว้แล้ว — หน้าใหม่ที่เรียก `authService` ต้องวางเองด้วย
  - ทดสอบในเครื่องได้ด้วย test key ของ Cloudflare: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` (ผ่านเสมอ)

## Authentication → Rate Limits
- [ ] **Sign-ins and sign-ups** เพิ่มเป็น 300 ต่อ 5 นาที — login ทุกครั้งผ่าน Vercel จึงนับเป็น IP เดียวกันหมดในมุมของ Supabase

## ตรวจว่าใช้ได้
- [ ] สมัครด้วยอีเมลจริง → ได้อีเมลที่มีรหัส 6 หลัก (ไม่ใช่ลิงก์) ภายใน 1 นาที
