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

<!-- ยังไม่มี -->

## ปิดกล่องที่ซ้อนอยู่แล้วแผงข้างนอกปิดตาม (2026-12-25)
- อาการ: กด Esc ในกล่อง "ลบผลงาน" แล้วแผงเอกสารที่ครอบอยู่ปิดไปด้วย หรือแผงที่ล็อกไว้กันไม่ให้กล่องข้างในปิด
- สาเหตุ: event `close` และ `cancel` ของ `<dialog>` ไม่ bubble ใน DOM แต่ React ส่งต่อขึ้นไปตาม component tree `onClose` ของกล่องข้างนอกจึงทำงานด้วย
- แก้: ใน `components/ui/Dialog.tsx` เช็ก `e.target === e.currentTarget` ก่อนทำงานทุกครั้ง

## เลือกไฟล์แล้วรายการว่าง ทั้งที่เลือกไฟล์สำเร็จ (2026-12-25)
- อาการ: ไฟล์ที่เลือกเพิ่มไม่ขึ้นในรายการเป็นบางครั้ง เช่น หลังแก้ชื่อไฟล์ก่อนหน้า; เทสต์ใน jsdom ผ่านปกติ
- สาเหตุ: `input.files` เป็น `FileList` แบบ live เมื่อ handler ล้าง `input.value = ''` รายการเดิมจะว่างทันที ถ้าอ่านไฟล์ในฟังก์ชันที่ส่งให้ `setState` React อาจเรียกฟังก์ชันนั้นหลังล้างแล้ว
- แก้: คัดลอกเป็น array (`Array.from(files)`) ก่อนเรียก `setState` (`features/me/AddFiles.tsx`); เทสต์ต้องจำลอง `FileList` ที่ว่างเมื่อล้างค่า (`DocumentsPage.test.tsx`)

## ภาพเต็มหน้าจาก Playwright เป็นแถบซ้ำกัน (2026-12-25)
- อาการ: ภาพ `fullPage` ของหน้ายาวมีส่วนบนของหน้าซ้ำเป็นช่วง ๆ ทั้งที่หน้าเว็บจริงปกติ
- สาเหตุ: เกิดเมื่อถ่ายหลายหน้าพร้อมกันใน Chrome ตัวเดียว ไม่ใช่บั๊กของหน้าเว็บ
- แก้: ถ่ายทีละหน้า และขยายความสูงของ viewport ให้เท่ากับหน้าแทนการใช้ `fullPage`

## สมัครสมาชิกบน production ได้ 500 `unexpected_failure` (2026-11-13)
- อาการ: `POST /auth/v1/signup` ตอบ 500 หลังรอ ~2.7 วินาที ผู้ใช้ไม่ถูกสร้าง; บน Supabase ใน Docker สมัครผ่านปกติ
- สาเหตุ: SMTP ของ Supabase cloud ใส่ช่อง **Username = `smtp.gmail.com`** (ชื่อ host) แทนอีเมล Gmail → Gmail ปฏิเสธการ login SMTP → ส่งรหัสยืนยันไม่ได้ → Supabase ยกเลิกการสมัคร (log ใน console ของ Turnstile เป็นแค่สัญญาณรบกวน)
- วิธีแยกสาเหตุ: สร้างผู้ใช้ผ่าน admin API (ไม่ส่งอีเมล) ถ้าผ่าน = trigger/DB ปกติ ปัญหาอยู่ที่อีเมล; อ่านค่า SMTP ด้วย Management API `GET /v1/projects/<ref>/config/auth`
- แก้: Username = อีเมล Gmail ผู้ส่ง, Password = App Password 16 ตัว, Site URL ต้องมี `https://`

## Vite ไม่เห็นไฟล์ที่แก้ (หน้าเว็บไม่อัปเดต) บน WSL + ไดรฟ์ D: (2026-11-13)
- อาการ: แก้ไฟล์ใน `apps/web/src` แล้วหน้าเว็บยังเป็นโค้ดเก่า
- สาเหตุ: repo อยู่บน `/mnt/d` (ไฟล์ระบบ Windows) inotify ไม่ทำงาน
- แก้: รัน dev server ด้วย `CHOKIDAR_USEPOLLING=1 CHOKIDAR_INTERVAL=500 pnpm -C apps/web dev`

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


## อีเมลลืมรหัสผ่านบนเว็บจริงส่งเป็นลิงก์แทนรหัส 6 หลัก / ลิงก์ขึ้น `requested path is invalid` (2026-11-28)
- สาเหตุ: template ใน `supabase/templates/` ไม่ขึ้น cloud เอง (มีผลแค่ Docker) และ Site URL บน cloud ไม่มี `https://`
- แก้: ใส่ `SUPABASE_ACCESS_TOKEN` ใน `.env` แล้วรัน `scripts/push-auth-emails.sh` (ส่งเฉพาะ template/OTP/Site URL — **ห้ามใช้ `supabase config push`** เพราะ config.toml เป็นค่า localhost)

## หน้าเว็บขึ้น "Failed to fetch dynamically imported module" หลัง deploy (2026-11-28)
- สาเหตุ: แท็บที่เปิดค้างก่อน deploy ขอไฟล์ chunk ชื่อเก่า (hash เปลี่ยนแล้ว) — ไม่ใช่โค้ดพัง
- แก้: `lib/chunkReload.ts` รีโหลดหน้าเองครั้งเดียว (กันวนลูป 30 วินาที) ทั้งจาก `vite:preloadError` และ `RouteError` (errorElement ครอบทุก route ใน `main.tsx`); หน้า error เป็นภาษาไทยแทนหน้าจอนักพัฒนา

## สถาบันได้รับอนุมัติแล้วแต่ออกเกียรติบัตรไม่ได้ ("สถาบันยังออกเกียรติบัตรไม่ได้" / `institution_not_ready`) (2026-11-28)
- สาเหตุ: `seed --dev` สร้าง "มหาวิทยาลัยตัวอย่าง" เป็น `approved` ตรง ๆ ในฐานข้อมูล → `wallet_address` เป็น null และไม่เคย `approveIssuer` บนเชน (API ต้องมีทั้งสถานะและ address)
- แก้: หน้า รายชื่อสถาบัน แสดงคำเตือน + ปุ่ม "ยืนยันสถานะ" เมื่อ approved แต่ไม่มี address → เจ้าหน้าที่กดแล้ว API (`setInstitutionApproval`) สร้าง address + ส่ง approveIssuer ให้เอง

## รูปโปรไฟล์/โลโก้/ภาพย่อ IPFS/ตัวอย่างเกียรติบัตรไม่ขึ้นบนเว็บจริง แต่ในเครื่องขึ้น (2026-11-28)
- สาเหตุ: CSP ใน `apps/web/vercel.json` เป็น `img-src 'self' data:` และ `frame-src` มีแค่ Turnstile → เบราว์เซอร์บล็อกรูปจาก Supabase/IPFS และ `blob:` (dev server ไม่ส่ง CSP เลยไม่เจอในเครื่อง)
- แก้: เพิ่ม `blob:`, Supabase, `gateway.pinata.cloud`, `ipfs.io` ใน `img-src` และ `frame-src`; เช็กด้วย `curl -sI <เว็บ> | grep -i content-security`

## "แสดงตัวอย่างไม่สำเร็จ" / สร้าง PDF เกียรติบัตรบนเว็บจริงได้ 500 แต่ในเครื่องได้ (2026-11-28)
- อาการ: `preview-certificate` ผ่านการตรวจสิทธิ์แล้วตอบ `500 internal_error`; test และสคริปต์ในเครื่องสร้าง PDF ได้
- สาเหตุ (ไม่เห็น log Vercel — ตัดทุกจุดที่อ่านไฟล์): ตัวสร้าง PDF อ่านไฟล์ตอนรัน 2 ที่ — ฟอนต์ Sarabun จาก `assets/` ผ่าน `process.cwd()` และ AFM ของ Helvetica ที่ pdfkit โหลดเป็นฟอนต์เริ่มต้น ซึ่ง bundle ของฟังก์ชัน catch-all อาจไม่มี
- แก้: ฝังฟอนต์ในโค้ด (`src/lib/fonts.generated.ts` สร้างจาก `scripts/embed-fonts.mjs`) + `new PDFDocument({ font: "" })` ไม่โหลด Helvetica → ระหว่าง render อ่านไฟล์ 0 ครั้ง (เช็กด้วยการดัก `fs.readFileSync`)

## ยืนยัน/ออกเกียรติบัตรแล้ว แต่ประวัติเหรียญไม่ลด (2026-11-29)
- ไม่ใช่บั๊กการหักเงิน: ธุรกรรมขึ้น Blockscout ครบ แต่ Sepolia ช่วงนี้ gasPrice ต่ำมาก (เช่น 17 wei/gas → ทั้งรายการ ≈ 0.000000000008 ETH) หน้าเดิมปัดทศนิยม 8 ตำแหน่งเลยเห็นเป็น 0
- แก้การแสดงผล: `formatGasAmount` (`lib/wallet.ts`) สลับหน่วย ETH → Gwei → wei ให้ค่าที่ไม่ใช่ 0 มองเห็นเสมอ; เช็กเองที่ `https://eth-sepolia.blockscout.com/api?module=account&action=txlist&address=<system wallet>`

## vitest ของเว็บขึ้น timeout หลายข้อ ทั้งที่โค้ดไม่ได้พัง (2026-12-23)
- อาการ: เทสต์ `apps/web` หมดเวลาแบบสุ่มคนละข้อในแต่ละรอบ รันไฟล์เดียวซ้ำแล้วผ่าน
- สาเหตุ: รัน vitest สองชุดพร้อมกัน (หรือรันคู่กับงานหนักอื่น) worker แย่ง CPU กัน
- แก้: รันทีละชุด และจำกัด worker: `pnpm -C apps/web exec vitest run --maxWorkers=4`; ห้ามใช้ `--pool=vmThreads` (เทสต์พัง 3 ข้อ)
- 2026-12-28 `app/router.test.tsx` ล้มในการรันเต็มชุด 4 ครั้ง คนละข้อ: การ `import` ครั้งแรกของหน้าที่โหลดแบบ `lazy()` นานกว่าเวลารอ 1000 ms ของ `findBy...`/`vi.waitFor` (วัดได้ 70–826 ms ตอนรัน 3 shard พร้อมกัน และ 475–2,923 ms เมื่อเพิ่ม busy loop เท่าจำนวน core ซึ่งทำให้ล้ม 6 ข้อ) แก้: โหลดหน้าเหล่านั้นใน `beforeAll` ให้เวลารอเหลือแค่การวาด ไม่ได้เพิ่มเวลารวมและไม่ retry; เทสต์ไฟล์อื่นที่เปิดหน้า `lazy()` แล้วล้มแบบเดียวกันให้ทำเหมือนกัน

## ช่องค้นหาที่เก็บคำค้นในที่อยู่หน้าเว็บกินตัวอักษรเมื่อพิมพ์เร็ว (2026-12-25)
- อาการ: ช่องที่ใช้ `useUrlState` (เช่น ค้นหาคำขอเข้าร่วม) พิมพ์ "ค่ายพัฒนาทักษะ" แล้วได้ไม่กี่ตัว; พิมพ์แทรกกลางคำหรือพิมพ์ผ่านแป้นมือถือได้ข้อความผิด; jsdom ไม่แสดงอาการ
- สาเหตุ: `RouterProvider` เปลี่ยนที่อยู่ใน `startTransition` ค่าของช่องจึงมาช้ากว่าการพิมพ์ React คืนค่าเก่าลงช่องก่อน
- แก้: ส่ง `flushSync: true` ใน `setSearchParams` (`apps/web/src/lib/useUrlState.ts`); เทสต์ใน Chrome: `apps/web/e2e/filters.spec.ts`

## ย้ายโฟกัสหลังปิดกล่องแล้วโฟกัสไม่ไป (2026-12-28)
- อาการ: เรียก `.focus()` ที่หัวข้อหน้าใน layout effect ตอนกล่องปิด แต่โฟกัสไม่ย้าย; jsdom ไม่แสดงอาการ
- สาเหตุ: `<dialog>` แบบ modal ยังเปิดอยู่ตอนนั้น หน้าข้างหลังเป็น inert
- แก้: ย้ายโฟกัสใน `useEffect`; ในเทสต์ใส่ `showModal`/`close` จำลองที่กันโฟกัสนอกกล่อง (`features/admin/lists.test.tsx`, `files.test.tsx`)

## กดปุ่มแล้วโฟกัสหลุดไปที่ body ระหว่างปุ่มทำงาน (2026-12-28)
- อาการ: ใช้คีย์บอร์ดกดปุ่ม ปุ่มขึ้นว่ากำลังทำ แล้วโฟกัสหายใน Chrome; jsdom ไม่แสดงอาการ
- สาเหตุ: Chrome ทิ้งโฟกัสของปุ่มที่ถูกตั้ง `disabled`
- แก้: ปุ่มในแถวใช้ `aria-disabled` และกันกดซ้ำในฟังก์ชันเอง; `Button loading` คืนโฟกัสให้เองอยู่แล้ว

## หลัง `refetch()` สำเร็จ หน้ายังเป็นค่าเก่า (2026-12-28)
- อาการ: โค้ดใน `.then()` ของ `refetch()` ของ TanStack Query ทำงานก่อนที่จอจะมีข้อมูลใหม่
- สาเหตุ: promise จบก่อนที่ React จะได้ข้อมูลและวาดใหม่
- แก้: สิ่งที่ต้องทำหลังข้อมูลมาถึง ให้ทำใน effect (ตัวอย่าง `components/ui/LoadError.tsx`)

## Docker Desktop เปิดไม่ขึ้นบน Windows เพราะ socket ค้าง (2026-12-28)
- อาการ: Docker Desktop ขึ้นกล่อง error ตอนเปิด `docker` ต่อไม่ได้; เกิดซ้ำบนเครื่องนี้ (9 พ.ย., 9 ธ.ค., 28 ธ.ค.)
- สาเหตุ: เปิด Docker จากเครื่องมือของแอป Claude desktop ซึ่ง Windows ให้เห็น `%LOCALAPPDATA%` เป็นสำเนาของแอปเอง (`%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Local`) ในนั้นมี `docker-secrets-engine\engine.sock` เก่าค้างอยู่ Docker จึงลบและสร้าง socket ไม่ได้; `Docker\run` ที่มี socket ค้างก็ให้อาการเดียวกัน
- แก้: ปิด Docker Desktop แล้วเปิดจาก Start menu หรือ Terminal ปกติ; ถ้ายังไม่ขึ้น เปลี่ยนชื่อ `%LOCALAPPDATA%\Docker\run` และ `%LOCALAPPDATA%\docker-secrets-engine` จาก Terminal ปกติ (เช่นต่อท้าย `.stale-<วันที่>`) แล้วเปิดใหม่ **ห้ามกด "Reset to factory defaults"** เพราะล้างการตั้งค่าและอาจล้าง volume ด้วย; ถ้ากังวลให้คัดลอก `docker_data.vhdx` ไว้ก่อน
- เปิด Docker แล้ว container ของโปรเจกต์อื่นที่ตั้ง restart ไว้จะเปิดเองด้วย

## หน้าคำขอยืนยันสถานะบอกว่าบันทึกลงบล็อกเชนแล้ว แต่ใบยังไม่ขึ้นเชน (2026-12-28)
- อาการ: กด "ยืนยัน" หรือ "ลองอีกครั้ง" แล้วขึ้นว่าสำเร็จ แต่ใบเป็น `pending` ไม่มี `tx_hash` หน้าตรวจสอบหาไม่พบ; โหมดเดโมไม่แสดงอาการ
- สาเหตุ: `review-file` ตอบ 200 พร้อม `anchor` แม้ `anchor.status` เป็น `pending` หรือ `failed` แต่เว็บดูแค่ว่ามี `anchor`
- แก้: `services/admin.ts` อ่าน `anchor.status` แล้วถือว่ายังไม่บันทึก (`chain_pending` / `anchor_failed`); ใบที่ค้างให้ `reconcile-txs` ปิดธุรกรรมก่อน แล้วกด "ลองอีกครั้ง"

## เปิด Vite dev server ตัวที่ 2 ไม่ได้: "Found another Vite dev process" (2026-12-28)
- อาการ: Playwright เปิด server โหมดเดโมและโหมดปกติพร้อมกันจาก `apps/web` ตัวที่ 2 หยุดทันที
- สาเหตุ: Vite 8 ล็อกให้มี dev server ได้ตัวเดียวต่อโปรเจกต์
- แก้: ใส่ `--bypass-lock` ให้ตัวที่ 2 (`apps/web/playwright.config.ts` เฉพาะเมื่อตั้ง `RUN_BOOK`)

## แก้ข้อความใน Word แล้วผังงานถูกตัดหรือคำบรรยายหลุดจากรูป (2026-12-28)
- อาการ: ข้อความใหม่ยาวกว่าเดิม หน้าเลื่อนไป 1 หน้า ผังงานเหลือครึ่งเดียว
- สาเหตุ: ผังงานเป็นรูปวาดลอยทับบรรทัดว่างที่เว้นไว้ จึงต้องเริ่มที่ต้นหน้าเสมอ
- แก้: ตั้ง "Page break before" ที่ย่อหน้าแรกของหน้าผังงาน และ "Keep with next" ที่ย่อหน้าของรูป แล้วเทียบเลขหน้าของคำบรรยายทุกรูปกับ PDF เดิม

## e2e ผ่านในเครื่อง แต่ใน CI ช่องติ๊กไปอยู่หลังแถบที่ค้างบนจอ (2026-12-28)
- อาการ: `focus.spec.ts` "Shift+Tab while selecting" ไม่ผ่านใน CI (Chromium 143 ของ Playwright) แต่ผ่านในเครื่อง (Chrome 147)
- สาเหตุ: จาก trace หน้าไม่เลื่อนตาม `scroll-margin-top` เมื่อโฟกัสด้วยคีย์บอร์ดใน 143; `scroll-padding` ใช้ได้ทั้งสองรุ่น
- แก้: ใช้ `scroll-padding-top` ที่ `:root` เฉพาะตอนโฟกัสอยู่หลังแถบ (`index.css`, `data-picking-bar`) ถ้าใส่ตลอด ปุ่มในแถบเองจะทำให้หน้ากระโดด

## เทียบรูปเกียรติบัตรผ่านบน Windows แต่ใน CI (Linux) ได้ "ไม่ตรงกับต้นฉบับ" (2026-12-31)
- อาการ: `verify-files.spec.ts` ไม่ผ่านเฉพาะไฟล์ที่ทำจากภาพนอกเบราว์เซอร์ (`scan-q30.jpg`, `signed.jpg`, `scanned.pdf`) ส่วน `verify-templates.spec.ts` ที่วาดทั้งต้นฉบับและสำเนาในเบราว์เซอร์เดียวกันผ่าน
- สาเหตุที่คาด: `pdf.js` ใช้ระบบฟอนต์ของเครื่องวาดตัวอักษร แต่ละระบบวางและทำความหนาไม่เท่ากัน จำลองบน Windows ด้วย `--font-render-hinting` ไม่ได้ผล
- แก้: `getDocument({ disableFontFace: true })` ใน `raster.ts` ให้วาดเป็นเส้นเหมือนกันทุกเครื่อง

## ภาพตัวอย่างและการเทียบกับต้นฉบับใช้ไม่ได้บนเว็บจริง: gateway สาธารณะของ IPFS ปฏิเสธไฟล์ (2027-01-02)
- อาการ: หน้าตรวจสอบได้ผล "ตรวจสอบแล้ว" แต่ขึ้น "แสดงภาพตัวอย่างไม่ได้ในขณะนี้"; ไฟล์เปิดจากลิงก์ IPFS ไม่ได้
- สาเหตุ: `gateway.pinata.cloud` ตอบ 403 "this content type cannot be served through the pinata public gateway" และ `ipfs.io` ตอบ 429 "switching to a service worker gateway only" ไม่เกี่ยวกับ beta 0.0.0.20 (โค้ดดึงไฟล์เหมือน 0.0.0.19)
- กระทบ: ภาพตัวอย่างและการเทียบไฟล์สำเนาในหน้าตรวจสอบ, ปุ่มเปิด/ดาวน์โหลดในแฟ้ม (`docUrl`), ลิงก์ CID; ไม่กระทบผลตรวจลายนิ้วมือไฟล์ และดาวน์โหลดจากลิงก์แชร์ (ไฟล์มาจาก Supabase)
- แก้ (D-098): ไฟล์มาจากสำเนาใน Supabase Storage ผ่าน API (`original-file` สำหรับหน้าตรวจสอบ, `certificate-file` สำหรับผู้ที่เข้าสู่ระบบ) ตรวจ SHA-256 เทียบกับเชนก่อนใช้เหมือนเดิม; ลิงก์ CID ชี้ไป `inbrowser.link`; เอา gateway ออกจาก CSP
- ระวัง: ไฟล์ที่ไม่มีคิวอาร์โค้ดของระบบ (เช่น ผลงานที่ผู้ใช้อัปโหลด) จะไม่มีภาพตัวอย่างบนหน้าสาธารณะโดยตั้งใจ (D-081) ไม่ใช่อาการนี้
