# API (apps/api) — สรุปสำหรับเล่ม (บทที่ 3–4)

โค้ด: `apps/api/src/routes/*.ts` (routes, รวมใน `src/routes/index.ts`) · `apps/api/src/lib/*.ts` (logic) · ทุก route ผ่าน `withHandler` (CORS, จับ error) · Vercel deploy เป็นฟังก์ชันเดียว `apps/api/api/[...route].ts` ที่ส่งต่อตาม path (D-048: Hobby จำกัด 12 ฟังก์ชัน) — URL ทุกเส้นเหมือนเดิม `/api/<ชื่อ route>`

## กติกากลาง
- ทุก route รับ `POST` (นอกนั้นตอบ `405 method_not_allowed`) และ `OPTIONS` (preflight)
- Header `Authorization: Bearer <access token ของ Supabase>` ยกเว้น `verify-certificate`, `original-file`, `public-portfolio` (สาธารณะ) และ cron (ใช้ `X-Cron-Secret`)
- Body เป็น JSON แบบ strict: ฟิลด์เกินหรือผิดชนิด → `400 invalid_input`
- Error ตอบเป็น `{ "error": "<code>" }` เท่านั้น ไม่ส่งข้อความดิบ; error ที่ไม่คาดคิด → `500 internal_error`
- "reauth" = ต้องเพิ่งล็อกอินด้วยรหัสทางอีเมลภายใน **5 นาที** (ไม่งั้น `403 reauth_required`); ถ้ายังไม่ยืนยัน OTP → `403 otp_required`
- error ร่วมของ route ที่ต้องล็อกอิน: `401 unauthorized`, `403 profile_missing`, `403 account_suspended`, `403 forbidden`, `429 rate_limited`
- เชนตอบไม่แน่ชัด → `503 chain_pending` (แถวใน `chain_txs` ค้าง `pending` แล้ว cron ปิดให้ ดูท้ายเอกสาร)

## สรุป route

| Route | ใครเรียกได้ | reauth | rate limit |
|---|---|---|---|
| `POST /api/upload-file` | ผู้ใช้ที่เข้าสู่ระบบแล้ว | ไม่ | 20/ชม./ผู้ใช้ |
| `POST /api/register-institution` | ผู้ใช้ที่เข้าสู่ระบบแล้ว | ไม่ | 3/วัน/ผู้ใช้ |
| `POST /api/approve-institution` | `platform_admin`, `super_admin` | ใช่ | — |
| `POST /api/issue-certificate` | ผู้มีสิทธิ์ออกของสถาบันนั้น | ใช่ | 20/นาที/ผู้ใช้ |
| `POST /api/preview-certificate` | ผู้มีสิทธิ์ออกของสถาบันนั้น หรือ owner/admin ของสถาบัน | ไม่ | 30/นาที/ผู้ใช้ |
| `POST /api/institution-settings` | owner/admin ของสถาบันนั้น | ไม่ | 30/นาที/ผู้ใช้ |
| `POST /api/account-settings` | ผู้ใช้ที่เข้าสู่ระบบแล้ว (ตัวเอง) | ใช่ | — |
| `POST /api/retry-chain-tx` | ผู้ออกใบรับรองนั้น (ที่ยังมีสิทธิ์ออก) หรือแอดมินสถาบัน | ใช่ | 10/นาที/ผู้ใช้ |
| `POST /api/revoke-certificate` | ผู้ออกใบรับรองนั้น (ที่ยังมีสิทธิ์ออก) หรือแอดมินสถาบัน | ใช่ | 20/นาที/ผู้ใช้ |
| `POST /api/verify-certificate` | ใครก็ได้ (ต้องผ่าน Turnstile) | ไม่ | 30/นาที/IP |
| `POST /api/original-file` | ใครก็ได้ที่มี `original_ticket` จาก `verify-certificate` | ไม่ | 60/นาที/IP |
| `POST /api/certificate-file` | ผู้ที่อ่านเกียรติบัตรใบนั้นได้ตาม RLS: เจ้าของ ผู้ออก ผู้ดูแลสถาบัน เจ้าหน้าที่ระบบ | ไม่ | 120/นาที/ผู้ใช้ |
| `POST /api/public-portfolio` | ใครก็ได้ (มีลิงก์ `/p/:slug`) | ไม่ | 60/นาที/IP |
| `POST /api/login` | ใครก็ได้ (Turnstile ตรวจโดย Supabase Auth) | ไม่ | 30/นาที/IP + ผิดเกิน 5 ครั้ง/15 นาที ต่อ IP+อีเมล |
| `POST /api/create-invitation` | ผู้ดูแลสถาบันนั้น (`is_inst_admin`) | ไม่ | — |
| `POST /api/accept-invitation` | ผู้ใช้ที่เข้าสู่ระบบแล้ว | ไม่ | — |
| `POST /api/manage-member` | ผู้ดูแลสถาบันนั้น (`is_inst_admin`) | ไม่ | — |
| `POST /api/request-join` | ผู้ใช้ที่เข้าสู่ระบบแล้ว (ไม่ใช่เจ้าหน้าที่ระบบ) | ไม่ | 10/นาที/ผู้ใช้ |
| `POST /api/suspend-user` | `platform_admin`, `super_admin` (บัญชีเจ้าหน้าที่ระงับได้เฉพาะ `super_admin`) | ใช่ | — |
| `POST /api/manage-platform-admin` | `super_admin` | ใช่ | — |
| `POST /api/system-status` | `super_admin` | ไม่ | — |
| `POST /api/record-export` | เจ้าหน้าที่ระบบ หรือผู้ดูแลสถาบัน (เฉพาะหมวด `institution_audit` ของสถาบันตัวเอง) | ไม่ | — |
| `POST /api/upload-image` | ผู้ใช้ที่เข้าสู่ระบบ (รูปโปรไฟล์ของตัวเอง) / ผู้ดูแลสถาบัน (โลโก้, ลายเซ็นผู้ลงนาม) / ผู้ออกหรือผู้ดูแลสถาบัน (แบบเกียรติบัตร) | ไม่ | 20/ชม./ผู้ใช้ |
| `POST /api/share-link` | เจ้าของผลงาน | ไม่ | 60/ชม./ผู้ใช้ |
| `POST /api/shared-file` | ใครก็ได้ที่มีลิงก์แชร์ | ไม่ | 60/นาที/IP |
| `POST /api/admin-files` | `platform_admin`, `super_admin` | ไม่ | — |
| `POST /api/manage-file` | `platform_admin`, `super_admin` | เฉพาะ `delete` | — |
| `POST /api/cron/purge-trash` | pg_cron เท่านั้น (วันละครั้ง) | — | — |
| `POST /api/cron/reconcile-txs` | pg_cron เท่านั้น | — | — |
| `POST /api/test-otp` | บัญชีทดสอบ `@certchain.test` ที่เข้าสู่ระบบด้วยรหัสผ่านแล้ว — ปิดอยู่ (`404`) ถ้า `TEST_OTP_BYPASS` ไม่ใช่ `true` | — | 20/นาที/IP |

## upload-file
อัปโหลดไฟล์เข้าแฟ้มสะสมผลงาน (§12.13, §15.13) **สแกนในหน่วยความจำก่อน** ผ่านแล้วจึงเขียน Storage + DB
- Input `multipart/form-data`: `file`, `context` = `portfolio` (MVP มีบริบทเดียว), `title` (1–200)
- ตรวจ: ขนาด ≤ 4 MB (เพดาน body ของ Vercel 4.5 MB, D-027), นามสกุล pdf/png/jpg/jpeg, **นามสกุล + type ที่แจ้ง + magic bytes ต้องตรงกัน**, PDF ห้ามมี `/JavaScript /JS /OpenAction /AA /Launch /EmbeddedFile /RichMedia /XFA` (รวมแบบ `#xx` escape)
- เก็บที่ `portfolio/<uid>/<uuid>.<ext>` (bucket private) + แถว `portfolio_items` (`doc_hash` sha256, `size_bytes`) ; โควตา `system_config.portfolio_quota_mb` (50 MB)
- ถ้าเขียนแถว DB ไม่สำเร็จ จะลบไฟล์ที่เพิ่งเก็บทิ้ง
- ไฟล์ไม่ผ่าน: บันทึก `audit_logs` (`upload_rejected`, เหตุผล + 16 ไบต์แรกเป็น hex เท่านั้น)
- Output `201`: `{ id, path }` — เว็บเปิดไฟล์ด้วย signed URL (storage policy ให้เจ้าของอ่าน/ลบโฟลเดอร์ตัวเอง, 0006)
- Error: `400 invalid_input`, `401 unauthorized`, `409 quota_exceeded`, `413 file_too_large`, `422 file_empty | file_too_large | file_type_not_allowed | file_magic_mismatch | file_pdf_active_content`, `429 rate_limited`

## register-institution
ลงทะเบียนสถาบัน (PROJECT_PLAN §7) เขียน 4 อย่างใน transaction เดียวผ่าน SQL function `register_institution` (migration 0005, service role เท่านั้น): สถาบัน `pending`, สมาชิก owner, คำขออนุมัติ, เปลี่ยน role ผู้สมัครเป็น `institution_admin` (ถ้าเป็น learner/educator) และแจ้งเตือนเจ้าหน้าที่ระบบทุกคน
- Input: `name` (1–200), `address` (1–500), `contact_email` (อีเมล), `website` (URL http/https หรือว่าง, ไม่บังคับ)
- Output `201`: `{ id, status: "pending" }`
- MVP ไม่มีขั้นอัปโหลดหลักฐาน (D-025)
- Error: `400 invalid_input`, `401 unauthorized`, `409 already_registered` (มีสถาบันที่รออนุมัติหรืออนุมัติแล้ว), `429 rate_limited`

## approve-institution
อนุมัติ/ระงับสถาบัน และให้/ถอนสิทธิ์ผู้ออกบนเชน (`approveIssuer` / `revokeIssuer`)
- Input: `institution_id` (uuid), `approve` (boolean), `reason` (string ≤ 500, ไม่บังคับ; ใช้ตอนระงับ)
- Output `200`: `{ id, status: "approved" | "suspended", wallet_address, tx_hash }` (`tx_hash` เป็น `null` ถ้าเชนอยู่ในสถานะที่ต้องการแล้ว จึงไม่ส่ง tx ซ้ำ)
- ที่อยู่กระเป๋าของสถาบันสร้างครั้งแรกตอนอนุมัติ (custodial ตาม D-022; ไม่เก็บ private key)
- ถ้าสถาบันเป็น `approved` อยู่แล้วแต่ยังไม่มีที่อยู่ และขั้นบล็อกเชนไม่สำเร็จ ระบบล้างที่อยู่ที่เพิ่งสร้าง (`releaseInstWallet`) หน้าเจ้าหน้าที่จึงยังบอกว่าไม่มีสิทธิ์และให้กดยืนยันใหม่; ถ้าธุรกรรมยังรออยู่จะเก็บไว้ให้ `reconcile-txs` ตัดสิน (D-089)
- ผู้ออกของแพลตฟอร์มเอง (`is_platform`) ระงับไม่ได้ ตอบ `403 forbidden` เพราะเอกสารทุกใบที่เจ้าหน้าที่ยืนยันจะขึ้นว่าถูกเพิกถอน (D-089)
- Error: `400 invalid_input`, `403 reauth_required | otp_required | forbidden`, `404 not_found` (ไม่มีสถาบัน), `409 chain_pending` (มี tx ค้าง หรือสถานะเปลี่ยนระหว่างทำ — ลองใหม่), `503 chain_pending`

## issue-certificate
ออกใบรับรอง 1 ใบ: สร้าง PDF → คำนวณ hash → pin IPFS → บันทึกบนเชน
- Input: `institution_id` (uuid), `recipient_name` (1–120), `activity_name` (1–120), `description` (≤ 1000, ไม่บังคับ), `student_email` (อีเมล), `category` (`activity|academic|training|skill|award|other`, ไม่บังคับ), `expires_at` (ISO datetime, ไม่บังคับ), `idempotency_key` (uuid)
- Output `201`: `{ id, cert_uid, status, tx_hash, cid }`
- ส่ง `idempotency_key` เดิมซ้ำจะได้ผลเดิม (ผู้ออกคนเดิม); คนอื่นใช้คีย์เดียวกัน → `409 idempotency_conflict`
- ถ้าอีเมลตรงกับบัญชีที่**ยืนยันอีเมลแล้ว** ใบจะเป็น `verified` ทันที ไม่งั้น `unclaimed` แล้วระบบผูกใบให้เองเมื่อเจ้าของอีเมลยืนยันอีเมล (ดู "การรับใบ" ท้ายเอกสาร, 0009, D-034)
- **อัปโหลดไฟล์ของสถาบันเอง (D-042, เล่มรูปที่ 19):** ส่งแบบ `multipart/form-data` — `file` (PDF/PNG/JPG ≤ 4 MB ผ่าน `scanFile`) + `meta` (JSON ของ input ด้านบน) → ระบบไม่สร้าง PDF แต่ hash ไฟล์นั้นตรง ๆ, `file_url` ใช้นามสกุลจริง, `metadata.source = "upload"`; ไฟล์ไม่ผ่านการสแกน → `422 file_<reason>`
- **แม่แบบเกียรติบัตร (D-050, เฉพาะให้ระบบสร้าง):** `template` (`classic|modern|minimal|award`, ไม่ส่ง = `classic`), `signer_name` (1–80), `signer_title` (1–80, ใช้เมื่อมี signer_name) — เก็บใน `metadata` พร้อม `logo_url` ของสถาบัน เพื่อให้สร้างไฟล์ซ้ำได้ตรงเดิม; โหมดอัปโหลดไม่สนใจช่องเหล่านี้
- **แบบเกียรติบัตรของสถาบัน (D-073, เฉพาะให้ระบบสร้าง):** `custom` = `{ background_url, name_x, name_y (0.05–0.95), name_size (16–72 จำนวนเต็ม), name_color (#rrggbb) }` — `background_url` ต้องเป็นภาพจาก `upload-image` `kind: cert_background` ของสถาบันนี้ ไม่งั้น `400 invalid_input`; มี `custom` แล้วไม่ใช้ `template`/`signer_*`/โลโก้ (`metadata` เก็บ `{ custom }` อย่างเดียว); ดึงภาพไม่ได้ตอนสร้างไฟล์ → `502 issue_failed` (ใบเป็น `failed` ลองใหม่ได้)
- วันที่บนเกียรติบัตร (`issue_date`) ใช้เวลาเซิร์ฟเวอร์ (Asia/Bangkok) เสมอ — client ส่งวันที่มาไม่ได้
- Error: `400 invalid_input`, `403 reauth_required | otp_required | forbidden`, `409 institution_not_ready | idempotency_conflict`, `413 file_too_large`, `422 file_*`, `502 issue_failed`, `503 chain_pending`

## preview-certificate
PDF ตัวอย่างของแม่แบบเกียรติบัตร (มีลายน้ำ "ตัวอย่าง", รหัสเกียรติบัตรเป็นเลขศูนย์) ใช้ชื่อและโลโก้ของสถาบันจริง — ไม่บันทึกไฟล์ ไม่ขึ้น IPFS/เชน
- Input: `institution_id` (uuid), `template` (`classic|modern|minimal|award`), `recipient_name` / `activity_name` (≤ 120, ไม่บังคับ — ว่างใช้ข้อความตัวอย่าง), `signer_name` / `signer_title` (≤ 80, ไม่บังคับ), `custom` (ไม่บังคับ, เหมือน issue-certificate — ภาพต้องเป็นของสถาบันนี้)
- Output `200`: `application/pdf` (`cache-control: no-store`)
- โลโก้ดึงเฉพาะจาก bucket `public-images` ของโปรเจกต์ (PNG/JPEG ≤ 2 MB, timeout 5 วินาที) ดึงไม่ได้ = ไม่มีโลโก้
- สิทธิ์: ผู้มีสิทธิ์ออก (`can_issue`) หรือ owner/admin (`is_inst_admin`) — ให้หน้าแม่แบบเกียรติบัตรดูตัวอย่างได้แม้สถาบันยังรออนุมัติ
- Error: `400 invalid_input`, `403 forbidden`, `404 not_found`, `429 rate_limited`

## account-settings
ตั้งค่าบัญชีของตัวเอง (D-055) ต้องยืนยันตัวตนอีกครั้งทุก action
- `{ action: "two_factor", enabled }` → เปิด/ปิดการยืนยัน 2 ขั้นตอน; บัญชีที่บังคับเปิด (STRICT_ROLES หรือมีบทบาท owner/admin/issuer ในสถาบัน) ปิดไม่ได้ → `409 two_factor_forced`; บันทึก audit (`two_factor_enabled` เขียนผ่าน API เท่านั้นตั้งแต่ migration 0025)
- `{ action: "delete", confirm_email }` → ลบบัญชีตัวเองแบบเดียวกับเจ้าหน้าที่ลบ (`softDeleteUser`: แบน + `deleted_at` + `is_active=false`, audit `user.delete_self`); Error `400 confirm_email_mismatch`, `409 last_super_admin`, `409 institution_has_members`
- ส่งออกข้อมูล = ทำในเบราว์เซอร์จากข้อมูลที่ RLS ให้อ่านอยู่แล้ว (JSON) ไม่มี route

## institution-settings
ค่าเริ่มต้นของแม่แบบเกียรติบัตรของสถาบัน (หน้า แม่แบบเกียรติบัตร, migration 0024) — ใช้เติมฟอร์ม "ให้ระบบสร้างเกียรติบัตร" ล่วงหน้า ผู้ออกยังเปลี่ยนได้ทุกใบ
- Input (ครบทุกช่อง, `.strict()`): `institution_id` (uuid), `default_template` (`classic|modern|minimal|award` หรือ `null` = ทางการ), `default_signer_name` / `default_signer_title` (≤ 80 หรือ `null`; ตัดช่องว่าง, ว่าง = `null`; ไม่มีชื่อผู้ลงนาม → ตำแหน่งถูกล้างเป็น `null`)
- Output `200`: `{ default_template, default_signer_name, default_signer_title, signature_removed }` ที่บันทึกจริง; `signature_removed: true` = ชื่อผู้ลงนามเปลี่ยนหรือถูกล้าง ระบบจึงล้าง `default_signature_path` และลบไฟล์ลายเซ็นผู้ลงนามเดิม (D-071)
- เขียนด้วย service role (ไคลเอนต์ไม่มีสิทธิ์ UPDATE 3 คอลัมน์นี้) + `audit_logs` action `institution.template_defaults` (meta = ค่าใหม่)
- อ่าน: สมาชิก/เจ้าหน้าที่อ่านจากตาราง `institutions` ตาม RLS เดิม; `anon` อ่าน 3 คอลัมน์นี้ไม่ได้
- Error: `400 invalid_input`, `403 forbidden`, `404 not_found`, `429 rate_limited`

## retry-chain-tx
ลองส่งใบรับรองที่ `failed` ใหม่ (ถามเชนก่อนเสมอ จึงไม่ออกซ้ำถ้า tx เก่าขึ้นเชนทีหลัง)
- Input: `certificate_id` (uuid)
- Output `200`: เหมือน issue-certificate (`{ id, cert_uid, status, tx_hash, cid }`)
- **ผู้ไม่มีสิทธิ์ได้ `404 not_found`** เหมือนใบไม่มีอยู่ (ไม่เปิดเผยว่ามีใบนี้)
- Error: `400 invalid_input`, `403 reauth_required | otp_required`, `404 not_found`, `409 not_retryable | chain_pending | institution_not_ready`, `502 issue_failed`, `503 chain_pending`

## revoke-certificate
เพิกถอนใบรับรอง (`revokeCertificate` บนเชน) เฉพาะใบสถานะ `verified` / `unclaimed`
- Input: `certificate_id` (uuid), `reason` (1–500; เก็บใน DB เท่านั้น ไม่ลง audit meta และไม่ขึ้นเชน)
- Output `200`: `{ id, status: "revoked", tx_hash }`
- **ผู้ไม่มีสิทธิ์ได้ `404 not_found`** เหมือนใบไม่มีอยู่
- Error: `400 invalid_input`, `403 reauth_required | otp_required`, `404 not_found`, `409 not_revocable | chain_pending`, `503 chain_pending`

## verify-certificate
ตรวจใบรับรองแบบสาธารณะ **อ่านเชนก่อนเสมอ** — ถ้าเชนไม่รู้จักใบนี้ จะไม่แสดงข้อมูลจาก DB เลย
- ต้องมี Turnstile token (`turnstile`) ทุกครั้ง
- Input (อย่างใดอย่างหนึ่ง):
  - JSON: `{ id: uuid, turnstile }` หรือ `{ cert_uid: "0x…64 hex", turnstile }`
  - JSON แบบชุด (D-035, ที่เว็บใช้): `{ doc_hashes: ["64 hex", …], ids: [uuid, …], turnstile }` — SHA-256 ที่เบราว์เซอร์คำนวณเอง + รหัสที่อ่านจาก QR ของไฟล์ที่ hash ไม่อยู่บนเชน; รวมกัน 1–20 รายการ นับเป็น 1 request (rate limit + Turnstile)
  - `multipart/form-data`: ฟิลด์ `file` (PDF ≤ 4 MB ขึ้นต้น `%PDF-`) และ `turnstile` — เก็บไว้ให้ client เก่า เว็บไม่ส่งไฟล์แล้ว
- Output `200`: `{ status: "verified" | "unverified" | "revoked" | "expired", chain: { issued_at, revoked, doc_hash } | null, certificate: { activity_name, recipient_name, institution, issued_by_name, issued_at, expires_at, original_ticket } | null }`; `chain.doc_hash` (64 hex) ให้เบราว์เซอร์ตรวจต้นฉบับที่ได้จาก `original-file` ก่อนใช้ **D-081:** ไม่ส่งรหัสเกียรติบัตร, certUid, tx hash, กระเป๋าสถาบัน, CID และ contract; `original_ticket` (D-098) ใช้ขอต้นฉบับมาวาดภาพตัวอย่างที่เบลอรหัสและเทียบสำเนา (D-035) เท่านั้น หน้าเว็บไม่แสดง และเป็น `null` เมื่อเจ้าของซ่อนชื่อผู้รับ (ยกเว้นคำตอบ `ids` ที่ใช้เทียบสำเนา) หรือไฟล์อยู่ในถังขยะ
  - แบบชุดตอบ `{ hashes: [<ผลข้างบน>…], ids: [<ผลข้างบน>…] }` เรียงตามลำดับที่ส่งมา
  - ทุกคำขอบันทึกลง `verification_events` (D-083): ใบที่ถูกตรวจ, `method` (`code`/`file`/`copy`), ผล, เวลา — ไม่เก็บ IP หรือรหัสที่กรอก
  - `unverified`: เชนไม่รู้จัก (`chain` และ `certificate` เป็น `null`)
  - `certificate` เป็น `null` ถ้า hash ใน DB ไม่ตรงกับเชน
- Error: `400 invalid_input | file_invalid | captcha_failed`, `403 captcha_failed`, `429 rate_limited`, `500 internal_error` (อ่านเชน/DB ไม่ได้ — ไม่ใช่ `503 chain_pending`)

## original-file / certificate-file (D-098)
ไฟล์ของเกียรติบัตรมาจากสำเนาใน Supabase Storage (bucket `certificates`, private) ไม่ได้ดึงจาก gateway ของ IPFS
- `original-file` (สาธารณะ): `{ doc_hash, ticket }` → `200` ไบต์ของไฟล์ (`application/octet-stream`, `no-store`)
  - `ticket` = `<เวลาหมดอายุ>.<HMAC-SHA256>` ผูกกับ `doc_hash` ใบเดียว อายุ 30 นาที ออกให้ในคำตอบของ `verify-certificate` ซึ่งผ่าน Turnstile แล้ว
  - ไม่ส่ง signed URL เพราะ path มีรหัสเกียรติบัตร ซึ่งคำตอบสาธารณะห้ามมี (D-081)
  - เบราว์เซอร์ตรวจ SHA-256 เทียบกับเชนก่อนใช้ แล้วแสดงเฉพาะภาพที่เบลอรหัสกับคิวอาร์โค้ด
  - Error: `403 ticket_invalid` (แก้ไข หมดอายุ หรือเป็นของไฟล์อื่น), `404 not_found` (ไม่มีไฟล์หรืออยู่ในถังขยะ)
- `certificate-file` (ต้องเข้าสู่ระบบ): `{ id }` → `{ url }` signed URL อายุ 1 ชั่วโมง; อ่านแถวด้วยสิทธิ์ของผู้เรียก (RLS) จึงไม่มีรายการสิทธิ์ชุดที่สอง
  - Error: `404 not_found` (ไม่มีสิทธิ์ ไม่มีไฟล์ หรืออยู่ในถังขยะ), `502 file_unavailable`

## public-portfolio
ข้อมูลของหน้า `/p/:slug` (แฟ้มสะสมผลงานที่แชร์) — ใช้ service role เพราะ bucket `portfolio` เป็น private (D-027)
- Input: `{ slug }` (รูปแบบ `^[a-z0-9]{10}$` ไม่ตรง → `404` ทันทีโดยไม่อ่าน DB)
- เปิดได้เมื่อความเป็นส่วนตัวเป็น "เปิดให้ทุกคน" หรือ "เฉพาะคนที่มีลิงก์"; "เฉพาะฉัน" / บัญชีที่ลบหรือถูกระงับ ตอบ `404 not_found` เหมือน slug ที่ไม่มีอยู่
- Output `200` (allow-list ทีละฟิลด์):
  - `profile`: `first_name, last_name, role, bio, skills, university, education_level, position, avatar_url, verified, verified_by_label` + `address`, `phone`, `email` เฉพาะเมื่อเจ้าของเลือกแสดง (ค่าเริ่มต้นซ่อน, D-042, D-070); ชื่อ/การศึกษาเป็น null เมื่อเจ้าของซ่อน — **ไม่มี** id
  - `certificates`: ใบที่ `status = verified` และเจ้าของไม่ได้ซ่อน (`visibility`): `id, activity_name, institution_name, issued_at, expires_at`
  - `items`: ผลงานที่ตั้ง "แสดงในแฟ้มที่แชร์" (`is_public`): `id, title, mime_type, size_bytes, created_at, url` (signed URL อายุ 10 นาที)
- ข้อจำกัด: signed URL มี path ของไฟล์ซึ่งขึ้นต้นด้วย uuid ของเจ้าของ (โครงสร้าง bucket ของ D-027)
- Error: `400 invalid_input`, `404 not_found`, `429 rate_limited`

## login
เข้าสู่ระบบด้วยรหัสผ่านผ่าน API แทนการเรียก Supabase ตรงจากเบราว์เซอร์ เพื่อนับครั้งที่ผิดฝั่ง server (D-024)
- Input JSON: `{ email, password, turnstile? }`
- ลำดับ: จำกัด 30 ครั้ง/นาที/IP → นับแถว `login_events` ที่ `success = false` ของอีเมล + IP นี้ใน 15 นาที ถ้าครบ 5 ตอบ 429 โดยไม่เรียก Supabase → เรียก `signInWithPassword` (ส่ง `turnstile` เป็น `captchaToken`) → บันทึก `login_events` ทุกครั้ง (IP, user agent, ผลลัพธ์)
- Turnstile token ใช้ได้ครั้งเดียว API จึงไม่ตรวจเอง ให้ Supabase Auth ตรวจ (ต้องเปิด CAPTCHA ตาม `docs/setup-auth.md`) ซึ่งกันทางที่เรียก Supabase ตรงด้วย
- Output `200`: `{ access_token, refresh_token }` → เว็บเรียก `supabase.auth.setSession`
- Error: `400 invalid_input`, `401 invalid_credentials | email_not_confirmed` (รหัสผิดกับไม่มีบัญชีตอบเหมือนกัน), `403 captcha_failed`, `429 rate_limited`, `500 internal_error`

## cron/reconcile-txs
ปิดแถว `chain_txs` ที่ค้าง `pending` เกิน 2 นาที โดย **ถามเชนว่าผลเกิดขึ้นแล้วหรือไม่** (ไม่ต้องรู้ hash/nonce)
- เรียกโดย Supabase pg_cron ทุก 2 นาที ด้วย header `X-Cron-Secret` (เทียบแบบ constant-time)
- Input: ไม่มี body; รับเฉพาะ `POST` (ไม่มี `OPTIONS` เพราะ pg_cron เรียกจาก server ไม่ใช่เบราว์เซอร์)
- Output `200`: `{ confirmed, failed, waiting, staleCerts }`
- กติกา:
  - เห็นผลบนเชน → `confirmed` และปรับสถานะใบ/สถาบันด้วย conditional update (ไม่ทับสถานะที่เปลี่ยนไปแล้ว; ไม่เขียน hash เป็น `null` ทับของเดิม)
  - ยังไม่เห็นผลและค้าง > 15 นาที → `failed` (ใบที่ออกจะเป็น `failed` ให้กด "ลองใหม่"; `approve_issuer` ของสถาบันที่ `approved` อยู่แล้วล้างที่อยู่ที่ไม่ได้สิทธิ์); ยังไม่ถึง 15 นาที → `waiting`
  - ใบ `pending` > 15 นาทีที่ไม่มี tx ค้าง (ตายก่อนส่ง) → `failed`
  - approve/revoke_issuer ที่ปิดจากเชนไม่รู้ผู้อนุมัติ จึงไม่เขียน `approved_by`
- Error: `401 unauthorized` (ไม่มี/ผิด secret), `405 method_not_allowed`

## การแจ้งเตือน (`src/lib/notify.ts`, D-034)
ทำหลังเขียนสถานะสำเร็จแล้ว **ไม่ทำให้ route ล้ม** ถ้าส่งไม่สำเร็จ (log อย่างเดียว); ผู้ที่เปลี่ยนสถานะได้จริง (route หรือ reconcile) เป็นผู้แจ้ง จึงไม่แจ้งซ้ำ
- แถว `notifications` ในแอป + อีเมลผ่าน Resend HTTP API (`RESEND_API_KEY`, `EMAIL_FROM`, ลิงก์จาก `APP_URL`) ถ้า `profiles.notify_email` เปิดอยู่ แล้วตั้ง `email_sent = true`; ไม่มีคีย์ = ไม่ส่งอีเมล (dev)
- บัญชีที่ถูกลบหรือระงับไม่ได้รับอะไร; template ภาษาไทย escape ค่าจาก DB ทุกช่อง; timeout 5 วินาที

| เหตุการณ์ | ผู้รับ | ช่องทาง |
|---|---|---|
| ออกใบรับรอง (`issue-certificate`, `retry-chain-tx`, reconcile) | ผู้รับที่มีบัญชี / ยังไม่มีบัญชี | ในแอป + อีเมล / อีเมลอย่างเดียว พร้อมลิงก์ `/verify/<id>` และ "สร้างบัญชี" |
| เพิกถอน (`revoke-certificate`, reconcile) | ผู้รับ | ในแอป + อีเมล (มีเหตุผล) / อีเมลอย่างเดียว |
| อนุมัติ / ไม่อนุมัติ / ระงับสถาบัน (`approve-institution`, reconcile) | เจ้าของบัญชีสถาบัน + ผู้ดูแลสถาบันที่ active | ในแอป + อีเมล (ไม่อนุมัติ = ระงับโดยไม่เคยอนุมัติ, D-030) |
| ผูกใบเมื่อยืนยันอีเมล (trigger 0009) | เจ้าของบัญชี | ในแอปอย่างเดียว 1 แถวต่อครั้ง (อีเมลได้ไปแล้วตอนออกใบ) |

ข้อจำกัด: ยังไม่มีโดเมนที่ยืนยันกับ Resend → ผู้ส่ง `onboarding@resend.dev` ส่งได้เฉพาะอีเมลเจ้าของบัญชี Resend (พอสำหรับเดโม); กระดิ่ง/หน้า `/notifications` อยู่ในรายการยืดข้อ 8

## การรับใบของผู้ที่ยังไม่มีบัญชี (claim, 0009)
- `confirmed_profile_id(email)` (service role): หาบัญชีที่ยืนยันอีเมลแล้วเท่านั้น — แถว `profiles` เกิดตั้งแต่สมัคร ถ้าจับคู่บัญชีที่ยังไม่ยืนยัน คนอื่นจะสมัครด้วยอีเมลผู้รับดักไว้ก่อนได้
- trigger `on_auth_user_created_claim` บน `auth.users` (insert หรือ `email_confirmed_at`/`email` เปลี่ยน): ผูก `student_id` + `claimed_at` ให้ใบที่ `student_id is null` และ `student_email` ตรงกัน; `unclaimed` → `verified`, `revoked` คงเดิม
- trigger `cert_owner_status` บน `certificates`: ใบที่มีเจ้าของแล้วเป็น `unclaimed` ไม่ได้ (กันกรณีผูกใบระหว่างที่ยังออกใบไม่เสร็จ)
- `studentIdHash` บนเชนไม่เปลี่ยน (D-020); ไม่มี route `claim-certificates` แยก เพราะ trigger ทำงานทุกครั้งที่ยืนยันอีเมล ไม่ขึ้นกับว่าเว็บเรียก route หรือไม่
- แก้อีเมลผู้รับของใบที่ยังไม่ถูกผูก (`update-recipient`) ยังไม่ทำ: พิมพ์อีเมลผิดให้เพิกถอนแล้วออกใหม่

## ซ่อม nonce gap (runbook)
อาการ: tx ใหม่ค้าง `pending` ต่อเนื่องแล้ว reconcile ปิดเป็น `failed` ทั้งที่กระเป๋าระบบมีเงิน — มักเกิดจาก nonce ที่จองไว้แต่ไม่เคยถูกส่ง ทำให้ tx ถัดไปทั้งหมดคิวรออยู่หลังช่องว่าง (retry ได้ nonce ที่สูงกว่า จึงไม่ช่วย)
1. `pnpm -C apps/api fill-nonce-gap` — อ่านอย่างเดียว แสดง nonce `latest` เทียบ `pending` (ถ้า pending > latest แปลว่าติด)
2. `pnpm -C apps/api fill-nonce-gap --fill` — ส่ง tx โอนเข้ากระเป๋าตัวเอง 0 ETH ที่ nonce = `latest` ด้วย fee x1.5 แล้วรอ 1 confirmation (พิมพ์เฉพาะ tx hash)
3. รันซ้ำจนกว่า `latest` = `pending`; ต้องมี `SEPOLIA_RPC_URL` และ `SYSTEM_WALLET_PRIVATE_KEY` ใน `.env`

## ตั้ง cron (Supabase SQL Editor หรือ `supabase db query --linked -f`)
secret อยู่ใน Vault ไม่อยู่ใน git (D-008) — ตั้ง `CRON_SECRET` ค่าเดียวกันใน Vercel env ด้วย

✅ ตั้งบน project จริงแล้ว 2026-10-21: `pg_cron` 1.6.4 + `pg_net` 0.20.4, job `reconcile-txs` (jobid 1) ทุก 2 นาที — รอบแรก API ตอบ `200`. ตรวจผลล่าสุด: `select status_code, content, created from net._http_response order by created desc limit 5;`

```sql
-- รันครั้งเดียวต่อ project (ผู้ใช้ทำเอง — ห้าม commit ค่าจริง)
select vault.create_secret('<CRON_SECRET>', 'cron_secret');
select vault.create_secret('https://<certchain-api>.vercel.app', 'api_url');
select cron.schedule('reconcile-txs', '*/2 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'api_url') || '/api/cron/reconcile-txs',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000
  );
$$);
```

ถ้า `pg_cron` / `pg_net` ยังไม่เปิด: Dashboard → Database → Extensions เปิดทั้งสอง (หรือ `create extension if not exists pg_cron with schema pg_catalog; create extension if not exists pg_net with schema extensions;`)

ตั้งซ้ำ/เปลี่ยน secret: ใช้ `vault.update_secret(id, value)` ถ้ามีชื่อนั้นแล้ว และ `cron.unschedule('reconcile-txs')` ก่อน `cron.schedule` ใหม่

## test-otp
ทางลัดข้ามรหัสยืนยันทางอีเมลสำหรับบัญชีทดสอบ (D-032, รายชื่อบัญชีใน `docs/test-accounts.md`)
- Input: header `Authorization` ของ session ที่ได้จากรหัสผ่าน ไม่มี body
- ลำดับ: `TEST_OTP_BYPASS !== "true"` → `404 not_found` → ตรวจ token → อีเมลต้องลงท้าย `@certchain.test` → `generateLink(magiclink)` (ไม่ส่งอีเมล) → `verifyOtp(token_hash)` → ตอบ `{ access_token, refresh_token }` ที่ `amr` เป็น `magiclink` (ผ่านทั้ง 2FA และ reauth 300 วินาทีของ D-021)
- เว็บเรียกแทน `sendLoginOtp` เมื่อ `VITE_TEST_OTP_BYPASS=true` และอีเมลเป็นบัญชีทดสอบ
- Error: `401 unauthorized`, `403 forbidden` (ไม่ใช่บัญชีทดสอบ), `404 not_found`, `429 rate_limited`

## สมาชิกสถาบันและคำเชิญ (D-037)
- `create-invitation` Input `{ institution_id, member_role: 'admin'|'issuer'|'member', max_uses 1–100 (ค่าเริ่ม 1), expires_in_hours 1–720 (ค่าเริ่ม 168), email? }` → รหัส 8 ตัว A–Z0–9 → `{ code, link: APP_URL/join/<code>, expires_at, member_role }`; **ให้สิทธิ์ `owner` ไม่ได้**; ยังไม่ส่งอีเมลเชิญ (ผู้ดูแลคัดลอกลิงก์ส่งเอง)
- `accept-invitation` Input `{ code }` (ไม่สนตัวพิมพ์) → ตรวจหมดอายุ (`410 invitation_expired`) / ใช้ครบ (`410`/`409 invitation_used_up`, นับแบบ compare-and-set) / อีเมลไม่ตรง (`403 invitation_wrong_email`) / ไม่พบ (`404 invitation_invalid`) → upsert สมาชิก `active`; เป็นสมาชิกอยู่แล้วตอบ `already: true` โดยไม่นับครั้ง; ไม่ลดสิทธิ์ `owner`
- `request-join` (D-051) Input `{ institution_id, action: 'request'|'cancel' }` → `request` สร้างแถว `pending` บทบาท `member` (ส่งซ้ำระหว่างรอ = ไม่เปลี่ยนอะไร; หลังถูกปฏิเสธ/ถูกนำออก เปิดแถวเดิมใหม่เป็น `member` ไม่คืนบทบาทเก่า) แล้วแจ้งเจ้าของ/ผู้ดูแลสถาบัน (`join_request`, ในแอป); `cancel` ถอนคำขอที่รออยู่ → Output `{ institution_id, status }`; Error `409 already_member | member_not_pending | staff_cannot_join`, `404 not_found` (สถาบันยังไม่อนุมัติ/เป็นสถาบันของระบบ)
- `manage-member` Input `{ institution_id, user_id, action: 'approve'|'reject'|'set_role'|'remove'|'verify', member_role? }` — `reject` ปิดคำขอที่รออยู่ (status `removed`), `approve`/`reject` แจ้งผู้ขอ (`join_approved`/`join_rejected`); `set_role` เฉพาะสมาชิกที่ active (`409 member_not_active`) ได้ 3 ระดับ `member|admin|issuer`; → ห้ามแก้ตัวเอง (`409 member_self_change`), ห้ามแตะ `owner` (`409 member_owner_locked`), `approve` เฉพาะคำขอที่รออยู่ (`409 member_not_pending`); `remove` = status `removed` (ใบรับรองที่ออกไปแล้วยังมีผล)
- ทุก action บันทึก `audit_logs` (`member.invite` / `member.join` / `member.approve` / `member.set_role` / `member.remove`, target = institution)

## ผู้ใช้และเจ้าหน้าที่ระบบ (D-037)
- `suspend-user` Input `{ user_id, suspend, reason? }` → ban ใน Supabase Auth (refresh token ใช้ต่อไม่ได้) + `profiles.is_active`; ห้ามระงับตัวเอง (`409 user_self_change`) และ `super_admin` (`403`); บัญชีเจ้าหน้าที่ระงับได้เฉพาะ `super_admin`; สถานะเดิมอยู่แล้ว = ไม่ทำอะไร → audit `user.suspend` / `user.unsuspend`
- `manage-user` (D-042, เล่มรูปที่ 42–48; staff + reauth): `{ action: 'delete', user_id }` → ban + `profiles.deleted_at` + `is_active=false` (ลบแบบซ่อน แถวยังอยู่ให้เกียรติบัตร/audit อ้างอิง) กติกาเดียวกับ suspend; `{ action: 'verify', user_id, approve }` → `verified_at/verified_by` หรือ `verification_rejected_at` (ออกจากคิวคำขอ); บัญชีเจ้าหน้าที่ → `409 not_verifiable` → audit `user.delete` / `user.verify` / `user.verify_reject`
- **ผู้ยืนยัน (D-045):** ทุกการยืนยันเขียน `verified_at`, `verified_by`, `verified_institution_id`, `verified_by_label` ("เจ้าหน้าที่ระบบ · ชื่อ" หรือชื่อสถาบัน); `manage-platform-admin add` ยืนยันบัญชีเจ้าหน้าที่ทันที (label "บัญชีเจ้าหน้าที่ระบบ"); `manage-member` เพิ่ม `action: 'verify'` (ผู้ดูแลสถาบัน, สมาชิกที่ active, ไม่ทับการยืนยันเดิม → `409 already_verified`) และ `approve` ยืนยันให้ด้วยถ้ายังไม่เคยยืนยัน
- `manage-platform-admin` Input `{ action: 'add'|'remove', email }` → `add`: มีบัญชีแล้วเปลี่ยน role เป็น `platform_admin` (+ เปิด 2FA) ไม่มีบัญชีส่งอีเมลตั้งรหัสผ่านผ่าน Supabase Auth (`inviteUserByEmail`) แล้วตั้ง role; `remove`: ลดเป็น `learner` รวมคนที่ถูกเชิญและยังไม่ยืนยันอีเมล (ล้างเครื่องหมายยืนยันที่ได้มาพร้อมสิทธิ์ด้วย, D-089); ห้ามแตะ `super_admin` (`409 admin_is_super`) และตัวเอง → audit `platform_admin.add` / `platform_admin.remove`

## system-status / record-export (D-037)
- `system-status` → `{ contract_address, wallet_address, balance_eth, issues_left, block, chain: { ok, ms }, ipfs: { ok, ms }, checked_at }`; `issues_left` = ยอดคงเหลือ ÷ (ค่าแก๊สปัจจุบัน × 470,362 gas ต่อการออกใบ, D-033); IPFS เช็กแค่ว่า gateway ตอบ (ไม่ใช่ 5xx); ไม่คืน private key
- `record-export` Input `{ category: 'audit'|'logins'|'chain'|'certificates'|'summary'|'institution_audit', rows ≤ 100,000, range, institution_id? }` → audit `export_report` (§12.14: ไฟล์ export มีข้อมูลส่วนบุคคล) — ไฟล์ CSV สร้างในเบราว์เซอร์ (UTF-8 BOM, กันสูตร Excel)

## คลังไฟล์และถังขยะ (D-039)
- `admin-files` Input `{ view: 'active'|'trash', source?: 'ipfs'|'storage', kind?: 'pdf'|'image'|'other', q? }` → `{ files: [{ id, source, name, kind, mime, size_bytes, owner, institution, cert_status, created_at, deleted_at, purge_at, deletable }] }`; ไฟล์ IPFS = PDF ใบรับรอง (`certificates.ipfs_cid`), ไฟล์ storage = `portfolio_items` (staff อ่านผ่าน RLS ไม่ได้ จึงอ่านด้วย service role)
- `manage-file` Input `{ source, id, action: 'delete'|'restore'|'open' }` → `delete` = ย้ายไปถังขยะ (ตั้ง `file_deleted_at` / `deleted_at`) **ลบ PDF ของใบรับรองที่ยังมีผลไม่ได้** (`409 file_in_use` — ได้เฉพาะ `revoked`/`failed`); `restore` = ล้างค่า; `open` = signed URL 300 วินาทีจาก bucket `certificates` หรือ `portfolio` (D-098); audit `file.trash` / `file.restore`
- ระหว่างอยู่ในถังขยะ: หน้า `/verify` ไม่แสดงภาพตัวอย่าง, แฟ้มสาธารณะและแฟ้มของเจ้าของไม่แสดงไฟล์ (policy `own read` ใน 0011)
- `cron/purge-trash` (`X-Cron-Secret`) → ไฟล์ที่อยู่ในถังขยะเกิน 30 วัน: IPFS = unpin ที่ Pinata แล้วตั้ง `file_purged_at`; storage = ลบ object + ลบแถว; ล้มเหลวรายไฟล์ไม่หยุดไฟล์อื่น และไม่ถูกตีว่าลบแล้ว (ลองใหม่รอบถัดไป) → audit `file.purge`
- ⚠️ unpin ต้องใช้ Pinata key ที่มีสิทธิ์ **unpin** — key ปัจจุบันมีแค่ `pinFileToIPFS` (ทดสอบแล้วได้ `403 NO_SCOPES_FOUND`)

```sql
-- ตั้งครั้งเดียวต่อ project (ใช้ secret ใน Vault ชุดเดียวกับ reconcile-txs)
select cron.schedule('purge-trash', '15 3 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'api_url') || '/api/cron/purge-trash',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000
  );
$$);
```

## upload-image (D-040)
- multipart `{ file, kind: 'avatar' | 'institution_logo', institution_id? }` → ตรวจ magic bytes (PNG/JPEG เท่านั้น, ≤ 2 MB → `413 image_too_large`, อื่น ๆ `422 image_invalid`) → เก็บที่ bucket สาธารณะ `public-images` path `avatars/<user>/<uuid>` หรือ `institutions/<id>/<uuid>` (client เลือก path ไม่ได้) → ตั้ง `profiles.avatar_url` / `institutions.logo_url` → ลบรูปเก่า → audit `image.avatar` / `image.logo`
- JSON `{ kind, institution_id?, remove: true }` → ลบรูปและล้างค่า
- **แบบเกียรติบัตร (D-073):** `kind: 'cert_background'` + `institution_id` → ผู้ออก (`can_issue`) หรือผู้ดูแลสถาบัน, ≤ 1 MB (`413 background_too_large`), path `institutions/<id>/backgrounds/<uuid>` → ตอบ `{ url }` ไม่ตั้งค่าใดในตาราง ไม่ลบไฟล์เก่า (ใบที่ออกแล้วสร้างไฟล์ซ้ำจากภาพนี้) → audit `image.cert_background`; ลบไม่ได้ (`400 invalid_input`)
- โลโก้: ต้อง `is_inst_admin` (`403 forbidden`)
- **ลายเซ็นผู้ลงนาม (D-071):** multipart `{ file, kind: 'institution_signature', institution_id }` → ต้อง `is_inst_admin` (`403 forbidden`), ≤ 512 KB (`413 image_too_large`), PNG จริงเท่านั้น (`422 image_invalid`), สถาบันต้องมีอยู่ (`404 not_found`) และบันทึกชื่อผู้ลงนามแล้ว (`409 signer_required`) → bucket **ส่วนตัว** `signatures` path `<institution_id>/<uuid>.png` → `institutions.default_signature_path` (ล้มเหลว = ลบไฟล์ใหม่ทิ้ง) → ลบไฟล์เดิม → audit `institution.signature` → `201 { signature_path }`; JSON `{ kind: 'institution_signature', institution_id, remove: true }` → ล้างค่า + ลบไฟล์ → `{ signature_path: null }`. ลบพื้นหลังกระดาษทำในเบราว์เซอร์ก่อนส่ง; ไม่มี URL สาธารณะ — renderer ดาวน์โหลดด้วย service role และพิมพ์เฉพาะใบที่ชื่อผู้ลงนามตรงกับ `default_signer_name` (issue-certificate / preview-certificate เก็บ `signature_path` ใน metadata)
- รูปโปรไฟล์โผล่บนหน้าแรก/หน้าแฟ้มสาธารณะเฉพาะคนที่ตั้งแฟ้ม "เปิดให้ทุกคน" (`search_public_profiles` ใน 0012 เรียงคนมีรูปขึ้นก่อน และคืน `avatar_url`, `skills`)

## share-link / shared-file (D-041)
- `share-link` (ต้องเข้าสู่ระบบ, เฉพาะเจ้าของผลงาน): `{ action: 'create', item_id, expires_in_days: 7|30|null }` → token สุ่ม 22 ตัว base62 → `{ id, token, url: APP_URL/s/<token>, expires_at }`; `{ action: 'list', item_id }` → ลิงก์ของตัวเอง (สถานะ, จำนวนครั้งที่เปิด); `{ action: 'revoke', id }`; ผลงานในถังขยะสร้างลิงก์ไม่ได้; audit `share.create` / `share.revoke`
- `shared-file` (สาธารณะ): `{ token }` → `{ title, mime_type, size_bytes, created_at, owner_name, url (signed 10 นาที), expires_at }` + นับการเปิด; หมดอายุ / ยกเลิก / ไม่มี / ไฟล์อยู่ในถังขยะ ตอบเหมือนกันหมด `404 share_unavailable`; **ใช้ได้แม้แฟ้มตั้งเป็นเฉพาะฉัน** (ผู้ถือ token เห็นไฟล์เดียว)
- **ลิงก์รวมหลายเอกสาร (D-042, เล่มรูปที่ 31–32):** `{ action: 'create_bundle', item_ids (≤20), cert_ids (≤20), expires_in_days }` → ต้องเป็นของผู้เรียกทั้งหมด (ผลงานไม่อยู่ในถังขยะ, เกียรติบัตร `verified|revoked`) ไม่งั้น `404 not_found`; `shared-file` ตอบ `{ kind: 'bundle', owner_name, expires_at, files[{ id, title, mime_type, size_bytes, created_at, url }], certificates[{ id, activity_name, institution_name, status, url, mime_type, codes: { cert_uid, tx_hash_issue, tx_hash_revoke, issuer_wallet, contract_address, ipfs_cid } }] }` (ลิงก์เดี่ยวตอบ `kind: 'file'`); `url` ของเกียรติบัตร = signed 10 นาทีจาก bucket ส่วนตัว `certificates` (`null` ถ้าไฟล์อยู่ในถังขยะ) → audit `share.create_bundle`
- ตาราง `share_links` (0013, 0017 เพิ่ม `item_ids`/`cert_ids` และ `item_id` เป็น null ได้): เจ้าของอ่านได้ทาง RLS, เขียนผ่าน API เท่านั้น, anon อ่านไม่ได้
- **ไฟล์ต้นฉบับของเกียรติบัตร (D-080):** ดาวน์โหลดได้ทางลิงก์แชร์เท่านั้น เจ้าของสร้างด้วย `create_bundle` (`cert_ids` 1 ใบ) ตั้งอายุและยกเลิกได้; `{ action: 'list_cert', cert_id }` → ลิงก์ของตัวเองที่มีใบนี้; ลิงก์ `/verify/:id` และคิวอาร์โค้ดบนใบแสดงแค่ผลตรวจสอบกับภาพตัวอย่างที่เบลอรหัส (D-081)

## wallet-history (D-043)
- staff (`platform_admin`, `super_admin`): `{ since? }` (ISO datetime) → `{ address, balance_eth, in_eth, out_eth, fees_eth, entries[{ hash, at, direction: 'in'|'out', counterparty, value_eth, fee_eth, ok, purpose }], source_ok }`
- ดึงจาก Blockscout Sepolia (`WALLET_EXPLORER_API`, ค่าเริ่มต้น `https://eth-sepolia.blockscout.com/api` ไม่ต้องใช้คีย์) ทั้ง `txlist` และ `txlistinternal`; ค่าแก๊สคิดเฉพาะธุรกรรมที่กระเป๋าระบบส่งเอง (`gasUsed × gasPrice`), ธุรกรรมที่ล้มเหลวไม่นับมูลค่าแต่นับค่าแก๊ส
- `purpose`: จาก `chain_txs.kind` ตาม `tx_hash` ก่อน ถ้าไม่มีใช้ method ของสัญญา (`issueCertificate`→`issue` ฯลฯ), สร้างสัญญา → `deploy`, เงินเข้า → `deposit`
- explorer ล่ม → `source_ok: false` + รายการว่าง (ยอดคงเหลือจาก RPC ยังแสดง), ไม่ตอบ error
- rate limit 30 ครั้ง/นาที/คน; ส่งออก CSV หมวด `wallet` ผ่าน `record-export`

## review-file (D-046)
- staff (`platform_admin`, `super_admin`): `{ action: 'list' }` → `{ items[{ id, title, mime_type, size_bytes, created_at, owner_id, owner_name, owner_avatar, url (signed 10 นาที) }] }` คิวไฟล์ที่ผู้ใช้อัปโหลดเองและยังไม่ได้ตรวจ (เก่าก่อน, สูงสุด 100)
- `{ action: 'decide', id, approve, note? }` → `review_status` = `verified|rejected` + `reviewed_by_label` ("เจ้าหน้าที่ระบบ · ชื่อ"); ปฏิเสธต้องมี `note` (`400 reject_reason_required`); ตรวจไฟล์ตัวเองไม่ได้ (`409 review_own_file`); ตัดสินซ้ำ → `409 already_reviewed` (compare-and-set บน `pending`) → audit `file.verify` / `file.reject`
- เจ้าของเห็นผลในแฟ้มสะสมผลงาน: รอตรวจสอบยืนยัน / ผ่านการยืนยัน (+ ผู้ตรวจ) / ไม่ผ่านการตรวจสอบ (+ ผู้ตรวจและเหตุผล)

