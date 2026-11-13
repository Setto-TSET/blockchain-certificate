# TROUBLESHOOTING.md — ปัญหาที่เจอและวิธีแก้ (CertChain)

> **Claude Code: ก่อนดีบักอะไร ค้นไฟล์นี้ก่อน (grep คำสำคัญ/ข้อความ error) — ห้ามแก้ปัญหาเดิมซ้ำจากศูนย์**
> เจอปัญหาที่เสียเวลาเกิน ~15 นาที → บันทึกทันที รูปแบบสั้น ๆ ตามด้านล่าง
> เรียงใหม่อยู่บนสุด

## รูปแบบการบันทึก
```
### [หมวด] หัวข้อสั้น ๆ
**อาการ:** ข้อความ error / สิ่งที่เห็น
**สาเหตุ:** อะไรทำให้เกิด
**วิธีแก้:** ทำอะไรถึงหาย (คำสั่ง/ไฟล์/บรรทัด)
**กันไม่ให้เกิดอีก:** (ถ้ามี)
```

---

## ปัญหาที่คาดไว้ล่วงหน้า (ยังไม่เจอจริง — เช็กตรงนี้ก่อนไล่หาเอง)

### [Auth] อีเมล OTP ไม่เข้า
**เช็กตามลำดับ:** spam folder → Supabase Dashboard > Logs > Auth ดู error → SMTP credentials (Resend: host `smtp.resend.com`, user `resend`, pass = API key) → ถ้ายังไม่มีโดเมน Resend ส่งได้เฉพาะอีเมลเจ้าของบัญชี → rate limit ของ Supabase (ค่า default ต่ำมากถ้ายังไม่ตั้ง custom SMTP)

### [PDF] ฟอนต์ไทยเป็นสี่เหลี่ยม/ช่องว่าง
**สาเหตุ:** ใช้ฟอนต์ built-in ของ pdf-lib (ไม่รองรับไทย) หรือลืม `registerFontkit`
**วิธีแก้:** `doc.registerFontkit(fontkit)` + `embedFont(sarabunBytes, { subset: false })` และวาดข้อความด้วย font ตัวนั้นทุกจุด

### [PDF] hash ไม่ตรงกันทั้งที่ render จาก input เดียวกัน
**สาเหตุ:** metadata เปลี่ยนทุกครั้ง (creation date) หรือ subset ฟอนต์ไม่ deterministic
**วิธีแก้:** `setCreationDate(new Date(0))`, `setModificationDate(new Date(0))`, `setProducer/Creator` คงที่, `subset:false`, `save({ useObjectStreams:false })` — ดู §15.5

### [DB] หน้าเว็บว่างเปล่า / query คืน 0 แถวทั้งที่มีข้อมูล
**สาเหตุ 90%:** RLS policy
**วิธีแก้:** ทดสอบ query เดิมด้วย service role → ถ้าได้ข้อมูล = RLS แน่นอน → ไล่ policy ของตารางนั้น ตรวจว่า helper (`is_inst_admin` ฯลฯ) เป็น `security definer` และ `auth.uid()` ไม่ null

### [Chain] tx ค้าง pending นาน / "nonce too low"
**สาเหตุ:** nonce ใน `system_wallet_state` ไม่ตรงกับเชน (เช่น tx หาย หรือมีคนส่งจาก wallet เดียวกันนอกระบบ)
**วิธีแก้:** อ่าน `provider.getTransactionCount(addr, 'pending')` → update `next_nonce` → รัน `reconcile-txs`

### [Chain] "insufficient funds for gas"
**วิธีแก้:** เติม Sepolia ETH จาก faucet ให้ system wallet; ตรวจ `check-wallet-balance` ว่าทำงานและตั้ง threshold ถูก

### [Supabase] project หลับ / เชื่อมต่อไม่ได้หลังหยุดใช้หลายวัน
**สาเหตุ:** free tier pause หลังไม่มี activity 7 วัน
**วิธีแก้:** Dashboard → Restore project; ป้องกันด้วย GitHub Actions keepalive (WORKFLOW §0.4)

### [API] CORS error ในเบราว์เซอร์
**เช็ก:** ตอบ `OPTIONS` ก่อนเสมอ, `Access-Control-Allow-Origin` ตรงกับ `APP_URL` (dev = `http://localhost:5173`), ส่ง header ครบทั้งเคส error

### [API] Function timeout ตอนทำ batch
**สาเหตุ:** Vercel Function มีเพดานเวลา (ค่าจริงดู DECISIONS.md หลัง Phase 0 Task 8)
**วิธีแก้:** ใช้ `waitUntil()` จาก `@vercel/functions` + chunk + ให้ cron `reconcile-txs` เก็บงานค้าง — ไม่ใช่เพิ่ม timeout

### [Upload] ไฟล์ที่ปกติดันโดนปฏิเสธ
**เช็ก:** magic bytes ตรงนามสกุลไหม (ไฟล์ที่ export จากบางโปรแกรมอาจมี BOM/preamble), PDF มี `/EmbeddedFile` จากการแนบไฟล์ไหม → ให้ผู้ใช้ Print to PDF ใหม่; ปรับ allowlist ที่ §12.13 ถ้าพบเคสสมเหตุสมผลที่ตกหล่น

---

## ปัญหาที่เจอจริง (บันทึกใหม่ด้านบนสุดของส่วนนี้)

## สมัครใช้งานได้ 500 หลังเปลี่ยน Supabase Auth ไป Gmail SMTP (2026-11-13)
- อาการ: `POST /auth/v1/signup` ตอบ 500 `{"code":"unexpected_failure","message":"Error sending confirmation email"}`; Supabase Logs > Auth: `535 5.7.8 Username and Password not accepted` (BadCredentials) จาก `gsmtp`
- ไม่ใช่สาเหตุ: ข้อความ CSP `connect-src ... data:,`, `No available adapters`, `OTS parsing error ... WOFF`, 401 ใน Network มาจาก iframe ของ Cloudflare Turnstile (`normal?lang=th`) ไม่เกี่ยวกับการสมัคร
- คำเตือน "Check your SMTP provider ... designed for sending personal rather than transactional email" ของ Supabase ขึ้นทุกครั้งที่ใช้ Gmail เป็นแค่คำเตือน กด Save ต่อได้
- เช็กแล้ว (ยังได้ 535 สองรอบ): host `smtp.gmail.com` port 465, สร้าง App Password ใหม่ วางโดยไม่มีช่องว่าง, Username = Gmail เต็ม, Sender = Gmail เดียวกัน
- วิธีแก้ที่ได้ผล: เปิดหน้าต่างไม่ระบุตัวตน ล็อกอินเฉพาะ Gmail ที่ใช้ส่ง → ลบ App Password เก่า สร้างใหม่ → ใน Supabase ลบค่าเดิมแล้วพิมพ์ Sender/Username ใหม่ + วาง Password ใหม่ (Ctrl+A ลบก่อน) → Save และกดยืนยันในกล่องคำเตือน → รหัสเข้าอีเมล
- สาเหตุที่น่าจะเป็น: App Password สร้างในบัญชี Google อื่นที่ล็อกอินค้างในเบราว์เซอร์ หรือช่อง Password ที่ซ่อนเป็นจุดยังเป็นค่าเก่า
- กันไม่ให้เกิดอีก: สร้าง App Password ในหน้าต่างไม่ระบุตัวตนเสมอ; ถ้ายังได้ 535 ทางสำรองคือ SMTP ของบริการ transactional ที่ยืนยันผู้ส่งรายอีเมลได้โดยไม่ต้องมีโดเมน (เช่น Brevo)

## Vercel API: FUNCTION_INVOCATION_FAILED ทุก route (2026-10-21)
- อาการ: `/api/health` ตอบ 500 `FUNCTION_INVOCATION_FAILED`; log: `SyntaxError: Cannot use import statement outside a module`
- สาเหตุ: `apps/api/tsconfig.json` ตั้ง `module: ESNext` → Vercel emit ESM แต่ `package.json` ไม่มี `"type": "module"` Node เลยโหลดเป็น CJS
- แก้: `module: CommonJS` (TS 6 ใช้คู่ `moduleResolution: Bundler` ได้; ไม่ต้องเติม `.js` ใน import) — ตรวจในเครื่องด้วยการ emit แล้ว `require` ทุกไฟล์ใน `api/`
- ข้อความ `error TS2339 ... SupabaseAuthClient` ใน build log ของ Vercel เป็นแค่ type check ของ Vercel (ไม่ทำให้ build ล้ม) — `pnpm -C apps/api typecheck` ในเครื่องผ่าน

## private key ใน `.env` หายหลังสร้างกระเป๋า (2026-10-21)
- อาการ: สคริปต์เขียน `DEPLOYER_PRIVATE_KEY` / `SYSTEM_WALLET_PRIVATE_KEY` แล้วอ่านกลับได้ถูกต้อง แต่ต่อมาค่ากลายเป็นว่าง หรือกลายเป็น address
- สาเหตุ: เปิด `.env` ค้างใน editor ระหว่างที่สคริปต์เขียน แล้ว save บัฟเฟอร์เก่าทับ (และใส่ address ลงช่อง private key) — เสีย Sepolia ETH จาก faucet ไป 2 ใบ
- แก้: ปิด `.env` ทุก editor ก่อนให้สคริปต์เขียน; สำรอง key ที่ `.env.wallet-backup` (ignored); ช่อง `*_PRIVATE_KEY` ต้องเป็น `0x` + 64 hex ไม่ใช่ address 42 ตัว

## gas บน Sepolia สูงกว่า hardhat 3–5 เท่า (2026-10-21)
- อาการ: `issueCertificate` 800,668 บน Sepolia vs 146k–191k บน hardhat; approve/revoke ก็สูงกว่า ~2.7 เท่า
- สาเหตุ: Sepolia อยู่บน hardfork ใหม่กว่าที่ Hardhat 2.29.1 จำลองได้ (`osaka`) และคิดค่าเขียน storage slot ใหม่ ≈ 110,946 gas (hardhat 22,100)
- วิธีตรวจ (ใช้ได้กับ Alchemy free tier ซึ่งไม่มี `debug_traceTransaction`): `eth_estimateGas` ไปที่ address สมมุติ + state override `code: 0x600160005500` (SSTORE slot 0) เทียบกับ `0x00`
- รายละเอียด + ผลต่อเล่ม: `docs/contract.md` หัวข้อ "ทำไม gas บน Sepolia สูงกว่า hardhat"

