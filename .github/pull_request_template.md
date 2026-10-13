## สรุป
<!-- ทำอะไร / งานไหนใน docs/plan/PROGRESS.md (เช่น M2-3) -->

## วิธีทดสอบ
<!-- คำสั่งหรือขั้นตอน -->

## Security checklist (ไม่ผ่าน = ไม่ merge)
- [ ] ไม่มี `.env` / private key / secret ใน diff
- [ ] Edge Function: ตรวจ JWT + role, zod (`packages/shared`), try/catch, ตอบ `{ error: code }` เท่านั้น, CORS เฉพาะ `APP_URL`
- [ ] ตาราง/คอลัมน์ใหม่: เปิด RLS, grant เฉพาะที่จำเป็น, มี pgTAP test ว่าผู้ใช้ A แตะข้อมูลผู้ใช้ B ไม่ได้
- [ ] Frontend: ไม่มี `dangerouslySetInnerHTML`, ไม่เก็บ token เอง, component ไม่เรียก supabase ตรง (ผ่าน `services/`)
- [ ] ข้อความ UI ตาม `docs/plan/GLOSSARY.md`, error แสดงผ่าน `msgOf()`
- [ ] อัปเดต `docs/plan/PROGRESS.md` แล้ว
