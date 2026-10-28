# API (apps/api) — สรุปสำหรับเล่ม (บทที่ 3–4)

โค้ด: `apps/api/api/*.ts` (routes) · `apps/api/src/lib/*.ts` (logic) · ทุก route ผ่าน `withHandler` (CORS, จับ error)

## กติกากลาง
- ทุก route รับ `POST` (นอกนั้นตอบ `405 method_not_allowed`) และ `OPTIONS` (preflight)
- Header `Authorization: Bearer <access token ของ Supabase>` ยกเว้น `verify-certificate`, `public-portfolio` (สาธารณะ) และ cron (ใช้ `X-Cron-Secret`)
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
| `POST /api/retry-chain-tx` | ผู้ออกใบรับรองนั้น (ที่ยังมีสิทธิ์ออก) หรือแอดมินสถาบัน | ใช่ | 10/นาที/ผู้ใช้ |
| `POST /api/revoke-certificate` | ผู้ออกใบรับรองนั้น (ที่ยังมีสิทธิ์ออก) หรือแอดมินสถาบัน | ใช่ | 20/นาที/ผู้ใช้ |
| `POST /api/verify-certificate` | ใครก็ได้ (ต้องผ่าน Turnstile) | ไม่ | 30/นาที/IP |
| `POST /api/public-portfolio` | ใครก็ได้ (มีลิงก์ `/p/:slug`) | ไม่ | 60/นาที/IP |
| `POST /api/login` | ใครก็ได้ (Turnstile ตรวจโดย Supabase Auth) | ไม่ | 30/นาที/IP + ผิดเกิน 5 ครั้ง/15 นาที ต่อ IP+อีเมล |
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
- Error: `400 invalid_input`, `403 reauth_required | otp_required | forbidden`, `404 not_found` (ไม่มีสถาบัน), `409 chain_pending` (มี tx ค้าง หรือสถานะเปลี่ยนระหว่างทำ — ลองใหม่), `503 chain_pending`

## issue-certificate
ออกใบรับรอง 1 ใบ: สร้าง PDF → คำนวณ hash → pin IPFS → บันทึกบนเชน
- Input: `institution_id` (uuid), `recipient_name` (1–120), `activity_name` (1–120), `description` (≤ 1000, ไม่บังคับ), `student_email` (อีเมล), `category` (`activity|academic|training|skill|award|other`, ไม่บังคับ), `expires_at` (ISO datetime, ไม่บังคับ), `idempotency_key` (uuid)
- Output `201`: `{ id, cert_uid, status, tx_hash, cid }`
- ส่ง `idempotency_key` เดิมซ้ำจะได้ผลเดิม (ผู้ออกคนเดิม); คนอื่นใช้คีย์เดียวกัน → `409 idempotency_conflict`
- ถ้าอีเมลตรงกับบัญชีที่**ยืนยันอีเมลแล้ว** ใบจะเป็น `verified` ทันที ไม่งั้น `unclaimed` แล้วระบบผูกใบให้เองเมื่อเจ้าของอีเมลยืนยันอีเมล (ดู "การรับใบ" ท้ายเอกสาร, 0009, D-034)
- Error: `400 invalid_input`, `403 reauth_required | otp_required | forbidden`, `409 institution_not_ready | idempotency_conflict`, `502 issue_failed`, `503 chain_pending`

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
- Output `200`: `{ status: "verified" | "unverified" | "revoked" | "expired", chain: { issuer, issued_at, revoked, contract_address, doc_hash } | null, certificate: <ข้อมูลสาธารณะ รวม ipfs_cid> | null }` — CID มาจาก DB ไม่ใช่เชน (D-033); `chain.doc_hash` (64 hex) ให้เบราว์เซอร์ตรวจต้นฉบับที่ดึงจาก IPFS ก่อนใช้เทียบ
  - แบบชุดตอบ `{ hashes: [<ผลข้างบน>…], ids: [<ผลข้างบน>…] }` เรียงตามลำดับที่ส่งมา
  - `unverified`: เชนไม่รู้จัก (`chain` และ `certificate` เป็น `null`)
  - `certificate` เป็น `null` ถ้า hash ใน DB ไม่ตรงกับเชน
- Error: `400 invalid_input | file_invalid | captcha_failed`, `403 captcha_failed`, `429 rate_limited`, `500 internal_error` (อ่านเชน/DB ไม่ได้ — ไม่ใช่ `503 chain_pending`)

## public-portfolio
ข้อมูลของหน้า `/p/:slug` (แฟ้มสะสมผลงานที่แชร์) — ใช้ service role เพราะ bucket `portfolio` เป็น private (D-027)
- Input: `{ slug }` (รูปแบบ `^[a-z0-9]{10}$` ไม่ตรง → `404` ทันทีโดยไม่อ่าน DB)
- เปิดได้เมื่อความเป็นส่วนตัวเป็น "เปิดให้ทุกคน" หรือ "เฉพาะคนที่มีลิงก์"; "เฉพาะฉัน" / บัญชีที่ลบหรือถูกระงับ ตอบ `404 not_found` เหมือน slug ที่ไม่มีอยู่
- Output `200` (allow-list ทีละฟิลด์):
  - `profile`: `first_name, last_name, role, bio, skills, university, education_level, position` — **ไม่มี** อีเมล ที่อยู่ id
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
  - ยังไม่เห็นผลและค้าง > 15 นาที → `failed` (ใบที่ออกจะเป็น `failed` ให้กด "ลองใหม่"); ยังไม่ถึง 15 นาที → `waiting`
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
