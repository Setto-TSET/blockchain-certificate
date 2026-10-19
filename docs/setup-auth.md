# ตั้งค่า Supabase Auth บนโปรเจกต์จริง (👤 ทำใน Dashboard)

> local ใช้ค่าจาก `supabase/config.toml` อยู่แล้ว ไฟล์นี้สำหรับโปรเจกต์ `blockchain-certificate` (ref `pnynjlyxlzsauinsqiog`) บน supabase.com ให้ค่าตรงกับ local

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

## ตรวจว่าใช้ได้
- [ ] สมัครด้วยอีเมลจริง → ได้อีเมลที่มีรหัส 6 หลัก (ไม่ใช่ลิงก์) ภายใน 1 นาที
