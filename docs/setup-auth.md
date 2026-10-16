# ตั้งค่า Supabase Auth บนโปรเจกต์จริง (👤 ทำใน Dashboard)

> local ใช้ค่าจาก `supabase/config.toml` อยู่แล้ว ไฟล์นี้สำหรับโปรเจกต์ `certchain-dev` บน supabase.com ให้ค่าตรงกับ local

## Authentication → Sign In / Providers → Email
- [ ] Confirm email: **เปิด**
- [ ] Email OTP Length: **6**, Email OTP Expiration: **600** วินาที
- [ ] Minimum password length: **8**, Password requirements: **Letters and digits**

## Authentication → URL Configuration
- [ ] Site URL: URL ของ `certchain-web` บน Vercel
- [ ] Redirect URLs: เพิ่ม `http://localhost:5173`

## Authentication → Emails → SMTP Settings (Resend)
- [ ] Enable custom SMTP: host `smtp.resend.com`, port `465`, user `resend`, password = `RESEND_API_KEY`
- [ ] Sender: ค่าเดียวกับ `EMAIL_FROM` ใน `.env` (ยังไม่มีโดเมน: ใช้ `onboarding@resend.dev` ส่งได้เฉพาะอีเมลเจ้าของบัญชี Resend)

## Authentication → Emails → Templates (คัดลอกทั้งไฟล์ไปวาง)
| Template | Subject | เนื้อหา |
|---|---|---|
| Confirm signup | รหัสยืนยัน 6 หลักสำหรับสมัครใช้งาน CertChain | `supabase/templates/confirmation.html` |
| Magic Link | รหัสยืนยัน 6 หลักสำหรับเข้าสู่ระบบ CertChain | `supabase/templates/magic_link.html` |
| Reauthentication | รหัสยืนยันตัวตนสำหรับทำรายการสำคัญใน CertChain | `supabase/templates/reauthentication.html` |

## Authentication → Attack Protection (หรือ Bot and Abuse Protection)
- [ ] เปิด **Enable CAPTCHA protection** → Provider **Turnstile** → ใส่ Secret Key เดียวกับ `TURNSTILE_SECRET_KEY`
  - จำเป็น: ทาง login ผ่าน `/api/login` นับครั้งที่ผิดได้ แต่ anon key เป็นค่าสาธารณะ ใครก็เรียก Supabase ตรงได้ CAPTCHA คือสิ่งที่กันทางนั้น (D-024)
  - เว็บต้องมี `VITE_TURNSTILE_SITE_KEY` ไม่งั้น Supabase ปฏิเสธ (`captcha_failed`)
  - ⚠️ **ยังห้ามเปิด** จนกว่าจะเพิ่ม Turnstile ให้ `signUp`, `signInWithOtp` (ขั้นรหัสทางอีเมล + reauth) และ `resend` ด้วย — Supabase บังคับ CAPTCHA กับทุกคำขอเหล่านี้ ตอนนี้มีแค่ `/api/login` ที่ส่ง token (ดู TODO ใน `PROGRESS.md`)

## Authentication → Rate Limits
- [ ] **Sign-ins and sign-ups** เพิ่มเป็น 300 ต่อ 5 นาที — login ทุกครั้งผ่าน Vercel จึงนับเป็น IP เดียวกันหมดในมุมของ Supabase

## ตรวจว่าใช้ได้
- [ ] สมัครด้วยอีเมลจริง → ได้อีเมลที่มีรหัส 6 หลัก (ไม่ใช่ลิงก์) ภายใน 1 นาที
