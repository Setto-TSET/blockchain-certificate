# PROGRESS.md — สถานะโปรเจกต์ CertChain

> **Claude Code: อ่านไฟล์นี้เป็นอันดับแรกทุก session และอัปเดตทุกครั้งที่จบงานย่อย**
> เก็บให้สั้น — ประวัติเก่าย้ายไปท้ายไฟล์ (Changelog) แบบบรรทัดเดียวต่อรายการ

อัปเดตล่าสุด: `2026-11-27` โดย: `Claude`

---

## 🎯 สถานะปัจจุบัน

- **Phase:** หลัง MVP — ปรับหน้าตา Positivus + เมนูโซนสถาบัน/เจ้าหน้าที่ระบบครบ (D-034) บน branch `feat/positivus-restyle` (push แล้ว ยังไม่ merge `main`)
- **กำลังทำ:** D-039 หน้าจอ 3 บทบาทตรงเล่มแล้ว (5 ช่วง commit) — รอผู้ใช้ตรวจบน localhost (Docker) แล้วเปิด PR → `main`; merge แล้ว migration `0009`–`0017` จะขึ้น Supabase cloud เอง
- **PR:** #4–#14, #16, #18, #20 merge เข้า `main` แล้ว; `feat/positivus-restyle` ยังไม่เปิด PR
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** 👤 ตรวจหน้าใหม่บน localhost → เปิด PR `feat/positivus-restyle` → merge → ถ่าย screenshot ใหม่ทั้งหมดสำหรับเล่ม (หน้าตาเปลี่ยน) → ตั้ง pg_cron `reconcile-txs` บน cloud (ยังค้าง) → (ถ้ามีเวลา) export XLSX/PDF, อีเมลเชิญสมาชิก
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod

## 🚧 ติดอยู่ / รอผู้ใช้

| เรื่อง | รออะไร | ตั้งแต่ |
|---|---|---|
| Phase 1 Task 12 | ✅ link + push 0001–0002 + seed super_admin + ตั้งค่า Auth/SMTP/templates (2026-10-19); 👤 เหลือ CAPTCHA + Rate Limits ใน `docs/setup-auth.md` และทดสอบสมัครด้วยอีเมลจริง | 2026-10-13 |
| `.env` ที่ root ของ checkout หลัก | 👤 กรอก 16 ค่า (สร้างไฟล์แล้ว, `WALLET_ENC_KEY`/`CRON_SECRET` สุ่มให้แล้ว) | 2026-10-15 |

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
| Supabase project (dev) | `pnynjlyxlzsauinsqiog` (ชื่อ `blockchain-certificate`, ap-southeast-1; link ไว้ที่ checkout หลัก) |
| Contract address (Sepolia) | `0xFbcE5F3961356B84E637D0A84eCb5199181b25e2` (รุ่นที่ 2, D-033, 2026-10-21; owner = system wallet; ยังไม่ verify บน Etherscan) — รุ่นแรก `0xCDb8…9b80` เลิกใช้ |
| System wallet address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (Sepolia, 2026-10-21; ใบเดียวกับ deployer; key ใน `.env` + สำรองที่ `.env.wallet-backup`) |
| Deployer address | `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` (ใบเดียวกับ system wallet — testnet เท่านั้น; ก่อนหน้านี้ key หาย 2 ใบ) |
| Migrations ที่ push แล้ว | `0001`–`0008` (ตรวจด้วย `supabase migration list --linked` 2026-10-21; 0003–0008 apply ผ่าน Supabase GitHub integration ตอน merge เข้า `main`) |
| Migration รอ push | `0009_admin_pages`, `0010_file_trash`, `0011_public_images`, `0012_share_links` (presence, audit ใบรับรองของสถาบัน, ซ่อน login ของ super_admin) — apply แล้วใน Docker; ขึ้น cloud ตอน merge `main` |
| Supabase ใน Docker | `supabase.exe start` ฝั่ง Windows; `.env.local` ชี้ให้เว็บ/API ในเครื่องใช้; seed `--dev` แล้ว; Mailpit `:54324`, Studio `:54323` |
| API routes ที่ deploy แล้ว | ทุก route บน `https://certchain-api.vercel.app` (Vercel `certchain-api`, 2026-10-21); env: Supabase 3 ค่า, `CRON_SECRET`, `WALLET_ENC_KEY`, `APP_URL`, `TEST_OTP_BYPASS`; ยังไม่มีค่า chain/Pinata/Turnstile |
| Repo | `https://github.com/Setto-TSET/blockchain-certificate` |

## 🧾 หนี้ทางเทคนิค / TODO ที่ตั้งใจข้ามไว้ก่อน

| รายการ | เหตุผลที่ข้าม | จะทำเมื่อ |
|---|---|---|
| re-encode รูป (`sharp`), AV engine, รูปโปรไฟล์, ไฟล์ > 4 MB | ตัดขอบเขต MVP (D-027) | หลัง MVP — เขียนเป็นข้อจำกัดในบท 5 |
| ลงทะเบียน 4 ขั้น + หลักฐาน, ออกใบ 6 ขั้น + พรีวิว PDF, เพิกถอนหลายใบ | ตัดขอบเขต MVP (D-025) | หลัง MVP |
| ทดสอบ C2 end-to-end (ลงทะเบียน → อนุมัติ → ออกใบ + reauth → เพิกถอน) บน Supabase local + Hardhat | เครื่องนี้ไม่มี Docker | ตอนเปิด Docker / ต่อ Supabase จริง |
| อีเมลแจ้ง login จากอุปกรณ์ใหม่ (§11) | นอก MVP | หลัง MVP (ข้อมูลอยู่ใน `login_events` แล้ว) |
| ยังไม่ซ่อม nonce gap อัตโนมัติ | ใช้สคริปต์มือ `fill-nonce-gap` พอสำหรับ MVP | ถ้า gap เกิดซ้ำ ให้ตรวจจับใน reconcile |
| เรียก `create-wallet` หลังสมัคร | เลื่อนออกจาก MVP (D-022) | หลัง MVP |

---

## Changelog (ใหม่อยู่บน, บรรทัดเดียวต่อรายการ)

- `2026-11-28` ปล่อย **CertChain beta 0.0.0.1** (branch `release/beta-0.0.0.1`, tag `v0.0.0.1`, GitHub pre-release) — กติกาเวอร์ชันใน `VERSIONING.md`; D-044 เอกสารที่ยืนยันแล้วขึ้น IPFS + เชน, nonce ซิงค์กับเชน (0021); แก้คัดลอกลิงก์บน http วงแลน

- `2026-11-28` SonarQube Community ใน Docker (`certchain-sonarqube`, :9000) + `scripts/sonar-scan.sh` + coverage (vitest v8): รอบแรก 8 issue (regex backtracking 3, PRNG 1, autoFocus 2, label 1, parseInt 1) แก้หมด → 0 bug / 0 vulnerability / 0 code smell / 0 hotspot, rating A ทุกด้าน, duplication 0%, coverage 54.2%, Quality Gate ผ่าน (new coverage 84.8%)

- `2026-11-28` D-043 ตรวจเอกสารที่อัปโหลด: หน้าคำขอยืนยันสถานะแยกแท็บ ทั้งหมด/สมาชิก/สถาบัน/เอกสาร, ดูตัวอย่าง ยืนยัน/ปฏิเสธ+เหตุผล (route `review-file`, migration 0019); หน้าอัปโหลดมีหลอด 0–100%, ตัวอย่างไฟล์, แก้ชื่อก่อนอัปโหลด, แจ้งเตือนมุมขวาล่าง "รอตรวจสอบยืนยัน"

- `2026-11-28` D-042 บัญชีเจ้าหน้าที่ผ่านการยืนยันอัตโนมัติ; สถาบันยืนยันสมาชิกได้ (อนุมัติคำขอ/ปุ่มยืนยันสถานะ); ทุกที่แสดง "ยืนยันโดย …" + ติ๊กบนการ์ดหน้าแรก; migration 0018

- `2026-11-28` เจ้าหน้าที่ระบบมีเมนู ข้อมูลส่วนตัว / อัปโหลดไฟล์ / ไฟล์ของฉัน ในโซน `/admin` (ใช้หน้าเดียวกับนักเรียน; ข้อมูลการทำงาน = หน่วยงาน + ตำแหน่ง); การ์ดโปรไฟล์ลิงก์ไป `/admin/profile` สำหรับเจ้าหน้าที่

- `2026-11-28` impeccable polish + animate โซนหลังเข้าสู่ระบบ: โฟกัสคีย์บอร์ดในเมนูสีเข้มมองเห็นได้, เอาขอบซ้ายหนาออกจากกล่องข้อผิดพลาด/toast, ไอคอนแทนอักษร ✓?✕ ↑↓, ปุ่มย้อนกลับเป็นวงกลมบนมือถือ; motion: แถบเมนู lime เลื่อนตามหน้า (View Transitions), พับเมนูนุ่ม, การ์ดโปรไฟล์ขยายจากรูป, การ์ดไล่ทีละใบ, toast/ข้อผิดพลาดมีจังหวะ; รองรับ reduced motion

- `2026-11-27` D-041 ออกจากระบบอัตโนมัติเมื่อไม่ใช้งาน 15 นาที (ทุกแท็บรวมกัน) → หน้าหลัก + ป๊อปอัพหมดเวลาการเชื่อมต่อ; หลอดนับถอยหลังในการ์ดโปรไฟล์ + เวลาที่เหลือในแถบเมนู

- `2026-11-27` D-040 แท็บ "เหรียญเข้า-ออก" ใน ประวัติการทำรายการและรายงาน: ยอดคงเหลือ/เข้า/ออก/ค่าแก๊ส + ตารางทุกธุรกรรมของกระเป๋าระบบจาก Blockscout (route `wallet-history`), กรองเข้า/ออก, ส่งออก CSV; เติม 0.05 ETH จาก Google faucet แล้ว (ยอด 0.0874)

- `2026-11-27` เติมค่าแก๊ส Sepolia ที่ /admin/system: ที่อยู่กระเป๋าระบบ + คัดลอก + คิวอาร์ (EIP-681), ลิงก์ faucet ทางการ 4 แห่ง (เปิดเอง ไม่ใช้บอท), ปุ่มโอนจาก MetaMask (สลับเป็น Sepolia ให้อัตโนมัติ, ≤ 1 ETH/ครั้ง); หน้าหลักเจ้าหน้าที่ (super_admin) เตือนเมื่อแก๊สพอออกได้ < 20 ใบ

- `2026-11-27` โครงหน้าหลังเข้าสู่ระบบแบบ file manager: แถบเมนูสีเข้มพับเป็นแถบไอคอนได้ (จำค่าไว้, มือถือเป็นลิ้นชัก) ไอคอนจาก Figma sidebar kit (Material) 5 ตัว + วาดเพิ่มบนกริดเดียวกัน, แถบบนมีช่องค้นหา + ปุ่มโปรไฟล์, breadcrumb; ปุ่มย้อนกลับทุกหน้าลอยมุมขวาล่าง

- `2026-11-27` ปุ่มโปรไฟล์มุมขวาบนทุกหน้าหลังเข้าสู่ระบบ (การ์ดโปรไฟล์โดยย่อ + เวลาที่เหลือของสิทธิ์ทำรายการสำคัญ 5 นาที + ออกจากระบบ); หน้า คลังไฟล์ และ ตรวจสอบเอกสาร เป็นแบบ file manager (ไทล์ประเภทไฟล์พร้อมจำนวน, ไฟล์ล่าสุด, ตาราง) คงสี Positivus

- `2026-11-27` D-039 หน้าจอทั้ง 3 บทบาทตามเล่ม (บทที่ 2 รูป 5–48): คำ "เกียรติบัตร", เมนูหลักตามเล่ม + เมนูเพิ่มเติม, เลือกบทบาทก่อนเข้าสู่ระบบ, ลงทะเบียนนักเรียน/สถาบันแยกฟอร์ม, สถาบัน (การ์ดนักเรียน, ข้อมูลสถาบัน+Facebook, อัปโหลดไฟล์เกียรติบัตรเองได้, เอกสารที่อัปโหลดแบบการ์ด, เพิกถอนหลายใบ), นักเรียน (ความเป็นส่วนตัวรายช่อง, ตรวจสอบเอกสาร ✓/?/✕, แชร์หลายไฟล์ลิงก์เดียว), เจ้าหน้าที่ (กราฟวงกลม, การ์ดสถาบัน/สมาชิก, ลบบัญชี, ยืนยันสถานะสมาชิก, เลือกหลายรายการ); migration 0013–0017

- `2026-11-27` หน้า `/me/dashboard` (ภาพรวม) เป็นหน้าหลักหลังเข้าสู่ระบบ: สรุปแฟ้มของฉัน + การ์ดแฟ้มสะสมผลงานแนะนำ (ไม่รวมของตัวเอง) + การ์ดสถาบัน; ป๊อปอัพทุกอันขึ้นกลางจอ; สคริปต์แชร์วงแลน
- `2026-11-27` D-038 ระบบแชร์ไฟล์: ลิงก์แชร์ผลงานรายชิ้น (หมดอายุ/ยกเลิกได้, `/s/:token`) + แชร์ใบรับรอง (ลิงก์ตรวจสอบ + ดาวน์โหลด PDF) + คิวอาร์โค้ด, migration 0012
- `2026-11-27` D-037 การ์ดแนวตั้งหน้าแรก (แฟ้มแนะนำ + สถาบัน) + อัปโหลดรูปโปรไฟล์/โลโก้ (`upload-image`, migration 0011, bucket `public-images`) + หัวหน้าแฟ้ม/สถาบันมีรูปใหญ่
- `2026-11-27` D-036 คลังไฟล์ (IPFS + ที่เก็บไฟล์ระบบ) + ถังขยะ 30 วัน + cron `purge-trash`, migration 0010 — 👤 ต้องสร้าง Pinata key ที่มีสิทธิ์ unpin และตั้ง pg_cron `purge-trash`
- `2026-11-27` impeccable finish review 2 รอบ: แก้ล้นจอมือถือ, ตัวอักษร 16px, ลบอีโมจิ (ใช้ `CertStatusBadge`), เมนูข้าง, ป๊อปอัพสมัคร; D-035 ลืมรหัสผ่าน (OTP) — 👤 ต้องตั้งแม่แบบ Reset Password ใน Supabase cloud
- `2026-11-27` D-034 เมนูโซนครบ: ภาพรวมสถาบัน/แอดมิน, ประวัติการทำรายการ (+CSV), สมาชิก + รหัสเชิญ + `/join/:code`, ผู้ใช้ (ระงับ/คืนสถานะ), เจ้าหน้าที่ระบบ, ศูนย์ log 5 แท็บ, ตั้งค่าระบบ; API ใหม่ 7 ตัว; migration 0009; test เว็บ 130 / API 257
- `2026-11-14` D-034 Positivus: token + หน้าแรก + `/verify` + ป๊อปอัพเข้าสู่ระบบ/สมัคร (ภาพจาก Figma AI) + ตัวเลือก "สถาบัน" ตอนสมัคร + ปุ่มย้อนกลับทุกหน้า + ปุ่มรูปตาช่องรหัสผ่าน
- `2026-11-13` แก้สมัครไม่ได้บน production: SMTP Username ใส่ host แทนอีเมล (TROUBLESHOOTING); Supabase ใน Docker + `dev:local` (API บน Node ไม่ต้อง vercel login)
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
