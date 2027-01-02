# ไดอะแกรมของระบบ (ER + Sequence)

สร้างจากของจริงเมื่อ 2026-11-07: ER จาก schema หลัง migration 0001–0009 (`information_schema` ของ DB ในเครื่อง) และ sequence จากโค้ดใน `apps/api/src/lib/issue.ts`, `revoke.ts`, `verify.ts`, `chain.ts` และ `apps/web/src/features/public/verify/`

ภาพ SVG/PNG สำหรับใส่เล่ม (THESIS_MAP บทที่ 3) อยู่ใน `docs/diagrams/` สร้างใหม่ได้ด้วย `bash scripts/render-diagrams.sh` หลังแก้ไฟล์นี้ GitHub แสดงไดอะแกรมจากไฟล์นี้ได้โดยตรง

- [1. ER: ข้อมูลหลัก](#1-er-ข้อมูลหลัก)
- [2. ER: ตารางการทำงานของระบบ](#2-er-ตารางการทำงานของระบบ)
- [3. Sequence: ออกใบรับรอง](#3-sequence-ออกใบรับรอง)
- [4. Sequence: ตรวจสอบใบรับรอง](#4-sequence-ตรวจสอบใบรับรอง)
- [5. Sequence: เพิกถอนใบรับรอง](#5-sequence-เพิกถอนใบรับรอง)

## 1. ER: ข้อมูลหลัก

แสดงเฉพาะคอลัมน์สำคัญ (คอลัมน์ทั้งหมดอยู่ใน PROJECT_PLAN §5 และ `docs/database.md`) ตารางที่ลงท้าย `_TBD` สร้างไว้แล้วแต่ยังไม่ได้ใช้ใน MVP (รายการ "ยืด")

```mermaid
%% file: er-core
erDiagram
    AUTH_USERS ||--|| PROFILES : "id"
    PROFILES ||--o{ INSTITUTIONS : "owner_id"
    PROFILES ||--o{ INSTITUTION_MEMBERS : "user_id"
    INSTITUTIONS ||--o{ INSTITUTION_MEMBERS : "institution_id"
    INSTITUTIONS ||--o{ VERIFICATION_REQUESTS : "institution_id"
    INSTITUTIONS ||--o{ CERTIFICATES : "institution_id"
    PROFILES ||--o{ CERTIFICATES : "issued_by"
    PROFILES |o--o{ CERTIFICATES : "student_id (ว่างได้จนผู้รับยืนยันอีเมล)"
    PROFILES ||--o{ PORTFOLIO_ITEMS : "student_id"
    PROFILES ||--o{ NOTIFICATIONS : "user_id"
    PROFILES ||--o| WALLETS : "user_id"
    INSTITUTIONS ||--o{ INVITATIONS_TBD : "institution_id"
    INSTITUTIONS ||--o{ INSTITUTION_DOCS_TBD : "institution_id"
    INSTITUTIONS ||--o{ CERTIFICATE_TEMPLATES_TBD : "institution_id"
    CERTIFICATE_TEMPLATES_TBD |o--o{ CERTIFICATES : "template_id"
    INSTITUTIONS ||--o{ ISSUE_JOBS_TBD : "institution_id"
    ISSUE_JOBS_TBD ||--o{ ISSUE_JOB_ITEMS_TBD : "job_id"
    ISSUE_JOB_ITEMS_TBD |o--o| CERTIFICATES : "certificate_id"

    AUTH_USERS {
        uuid id PK
        text email
        timestamptz email_confirmed_at "ผูกใบรับรองเมื่อยืนยัน (0009)"
    }
    PROFILES {
        uuid id PK "= auth.users.id"
        user_role role "learner / educator / institution_admin / platform_admin / super_admin"
        text email
        text first_name
        text last_name
        profile_visibility visibility "public / link_only / private"
        text share_slug UK "ลิงก์ /p/:slug"
        text_array skills
        boolean is_active
        timestamptz deleted_at
    }
    INSTITUTIONS {
        uuid id PK
        uuid owner_id FK
        text name
        text address
        text contact_email
        inst_status status "pending / approved / suspended"
        text wallet_address UK "issuer บนเชน"
        timestamptz approved_at
        uuid approved_by FK
    }
    INSTITUTION_MEMBERS {
        uuid id PK
        uuid institution_id FK "UK ร่วมกับ user_id"
        uuid user_id FK
        member_role member_role "owner / admin / issuer / member"
        member_status status
    }
    VERIFICATION_REQUESTS {
        uuid id PK
        uuid institution_id FK
        inst_status status "pending / approved / suspended"
        uuid reviewed_by FK
        text reject_reason
    }
    CERTIFICATES {
        uuid id PK "รหัสใต้ QR, ลิงก์ /verify/:id"
        text cert_uid UK "keccak256(id) = key บนเชน"
        uuid institution_id FK
        uuid issued_by FK
        uuid student_id FK
        text student_email
        text activity_name
        text doc_hash "SHA-256 ของ PDF = docHash บนเชน"
        text ipfs_cid
        text file_url "Storage (private)"
        cert_status status "pending / verified / unclaimed / revoked / failed"
        text tx_hash_issue
        text tx_hash_revoke
        boolean visibility
        uuid idempotency_key UK
        timestamptz expires_at
        jsonb metadata "ข้อความที่พิมพ์บนใบ"
    }
    PORTFOLIO_ITEMS {
        uuid id PK
        uuid student_id FK
        text title
        text file_url
        text doc_hash
        boolean is_public "แสดงในแฟ้มที่แชร์"
        bigint size_bytes
        text scan_status
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        notif_type type
        text title
        text link
        boolean is_read
        boolean email_sent
    }
    WALLETS {
        uuid user_id PK "FK profiles"
        text address UK
        text encrypted_private_key "AES-GCM, WALLET_ENC_KEY"
    }
    INVITATIONS_TBD {
        uuid id PK
        text code UK
    }
    INSTITUTION_DOCS_TBD {
        uuid id PK
        text doc_type
    }
    CERTIFICATE_TEMPLATES_TBD {
        uuid id PK
        jsonb layout
    }
    ISSUE_JOBS_TBD {
        uuid id PK
        int total
    }
    ISSUE_JOB_ITEMS_TBD {
        uuid id PK
        uuid certificate_id FK
    }
```

ตารางที่ลงท้าย `_TBD` คือ `invitations`, `institution_docs`, `certificate_templates`, `issue_jobs` และ `issue_job_items`

**สิ่งที่ไดอะแกรมไม่ได้แสดง:**
- **ความสัมพันธ์กับบล็อกเชน:** `certificates.cert_uid` เป็น key ของ struct `Certificate` ใน contract และ `doc_hash` ต้องตรงกับ `docHash` บนเชน ระบบอ่านสถานะจากเชนเป็นหลักเสมอ (§7)
- **สิทธิ์:** ทุกตารางเปิด RLS แบบ default-deny (D-015) ส่วนการเขียน `certificates`, `wallets`, `notifications` และ `profiles.role` ทำผ่าน service role ใน `apps/api` เท่านั้น

## 2. ER: ตารางการทำงานของระบบ

ตารางเหล่านี้ไม่มี foreign key ไปยังตารางหลัก (ลูกศรเส้นประคือความสัมพันธ์เชิงตรรกะ)

```mermaid
%% file: er-operations
erDiagram
    CHAIN_TXS }o..|| CERTIFICATES : "ref_id (kind = issue / revoke)"
    CHAIN_TXS }o..|| INSTITUTIONS : "ref_id (kind = approve_issuer / revoke_issuer)"
    SYSTEM_WALLET_STATE ||..o{ CHAIN_TXS : "nonce มาจาก next_nonce"
    AUDIT_LOGS }o..|| PROFILES : "actor_id"
    LOGIN_EVENTS }o..|| PROFILES : "user_id"

    CHAIN_TXS {
        uuid id PK
        text kind "issue / revoke / approve_issuer / revoke_issuer"
        uuid ref_id
        text tx_hash UK
        bigint nonce
        tx_status status "pending / confirmed / failed"
        bigint gas_used
        int attempts
    }
    SYSTEM_WALLET_STATE {
        int id PK "แถวเดียว"
        text address "system wallet = owner ของ contract"
        bigint next_nonce "จองแบบ atomic (reserveNonce)"
        numeric last_balance_wei
    }
    AUDIT_LOGS {
        bigint id PK
        uuid actor_id
        text action "เช่น certificate.issue"
        text target_type
        text target_id
        jsonb meta
    }
    LOGIN_EVENTS {
        bigint id PK
        uuid user_id
        text email
        inet ip
        boolean success
    }
    RATE_LIMITS {
        text key PK "verify:<ip> / login:<email>"
        int count
        timestamptz window_start
    }
    SYSTEM_CONFIG {
        text key PK
        jsonb value
    }
    CERTIFICATES {
        uuid id PK
    }
    INSTITUTIONS {
        uuid id PK
    }
    PROFILES {
        uuid id PK
    }
```

## 3. Sequence: ออกใบรับรอง

`POST /api/issue-certificate` (`createCertificate` → `finishIssue`) ทุกขั้นหลังบันทึกแถวลง DB ทำซ้ำได้อย่างปลอดภัย ปุ่ม "ลองอีกครั้ง" (`retry-chain-tx`) และ cron `reconcile-txs` จึงเรียกขั้นเดิมซ้ำได้โดยไม่ออกใบซ้ำ

```mermaid
%% file: sequence-issue
sequenceDiagram
    autonumber
    actor I as ผู้มีสิทธิ์ออกใบรับรอง
    participant W as เว็บ (React)
    participant A as API (Vercel)
    participant DB as Supabase Postgres
    participant S as Supabase Storage
    participant P as Pinata (IPFS)
    participant C as CertificateRegistry (Sepolia)
    participant M as Resend (อีเมล)

    I->>W: กรอก wizard (กิจกรรม, ผู้รับ) แล้วกด "ออกใบรับรอง"
    W->>A: POST /api/issue-certificate + JWT + idempotency_key
    A->>A: ตรวจ JWT, zod, ยืนยันตัวตนภายใน 5 นาที, canIssue(สถาบัน)
    A->>DB: สถาบัน approved และมี wallet_address?
    A->>A: render PDF จากแม่แบบคงที่ (QR → /verify/:id) แล้ว SHA-256 = doc_hash
    A->>DB: หาบัญชีผู้รับที่ยืนยันอีเมลแล้ว (confirmed_profile_id)
    A->>DB: INSERT certificates (status = pending)
    Note over A,DB: idempotency_key ซ้ำ = คืนแถวเดิม ไม่ออกใบซ้ำ
    A->>S: อัปโหลด PDF (bucket private)
    A->>P: pinFileToIPFS → CID
    A->>DB: UPDATE ipfs_cid
    A->>C: verify(cert_uid) — มีบนเชนแล้วหรือยัง?
    alt ยังไม่มี
        A->>DB: reserveNonce + INSERT chain_txs (pending)
        A->>C: issueCertificate(certUid, docHash, cid, issuer, studentIdHash) ด้วย system wallet
        C-->>A: tx hash + receipt
        A->>DB: chain_txs = confirmed
    else มีแล้ว (ส่งครั้งก่อนสำเร็จแต่ DB ไม่ได้บันทึก)
        A->>DB: อ่าน tx_hash จาก chain_txs
    end
    A->>DB: UPDATE status = verified (มีบัญชีผู้รับ) หรือ unclaimed (ยังไม่มี) เฉพาะแถวที่ยัง pending
    A->>DB: audit_logs + notifications (ถ้าผู้รับมีบัญชี)
    A->>M: อีเมลถึงผู้รับ พร้อมลิงก์ /verify/:id (best-effort)
    A-->>W: { id, status, tx_hash, cid }
    W-->>I: ป๊อปอัป "✅ ออกใบรับรองแล้ว"

    opt เชนตอบไม่ทันหรือผลไม่แน่ชัด
        A-->>W: 503 chain_pending (แถวยัง pending)
        Note over A,C: cron reconcile-txs ทุก 2 นาทีปิดงานให้ด้วยขั้นเดิม
    end
```

ผู้รับที่ยังไม่มีบัญชีจะได้ใบสถานะ `unclaimed` ซึ่งหน้าตรวจสอบสาธารณะยังแสดงเป็น ✅ เมื่อผู้รับสมัครแล้วยืนยันอีเมล trigger บน `auth.users` (0009) จะผูกใบเข้าบัญชีให้เอง (D-034)

## 4. Sequence: ตรวจสอบใบรับรอง

`POST /api/verify-certificate` ไม่ต้องเข้าสู่ระบบ แต่ต้องผ่าน Turnstile และจำกัด 30 ครั้งต่อนาทีต่อ IP ระบบอ่านสถานะจากเชนก่อนเสมอ ถ้าเชนไม่รู้จักใบนี้ จะไม่แสดงข้อมูลจาก DB เลย

### 4.1 จากลิงก์หรือ QR บนใบ (`/verify/:id`)

```mermaid
%% file: sequence-verify-link
sequenceDiagram
    autonumber
    actor V as ผู้ตรวจสอบ (ใครก็ได้)
    participant W as เว็บ /verify/:id
    participant A as API (Vercel)
    participant C as CertificateRegistry (Sepolia)
    participant DB as Supabase Postgres

    V->>W: สแกน QR หรือเปิดลิงก์
    W->>A: POST { id, turnstile }
    A->>A: Turnstile + rate limit
    A->>C: verify(keccak256(id))
    C-->>A: status 0 = ไม่มี / 1 = ใช้ได้ / 2 = เพิกถอน + docHash, issuer, issuedAt
    alt status = 0
        A-->>W: unverified (ไม่ส่งข้อมูลจาก DB)
    else มีบนเชน
        A->>DB: ข้อมูลสาธารณะของใบ
        A->>A: ใช้ข้อมูล DB เฉพาะเมื่อ doc_hash ตรงกับ docHash บนเชน
        A-->>W: verified / revoked / expired + certificate + chain.doc_hash
    end
    W-->>V: ตรา ✅ ตรวจสอบแล้ว / ❌ ถูกเพิกถอน / ⚠️ หมดอายุ / ❓ ไม่พบข้อมูล
```

### 4.2 จากไฟล์: ต้นฉบับ, ZIP, PDF ที่บันทึกใหม่ หรือรูปถ่าย (D-035)

ไฟล์ของผู้ใช้ไม่ออกจากเบราว์เซอร์ API ได้รับเฉพาะ hash และรหัสที่อ่านได้จาก QR

```mermaid
%% file: sequence-verify-file
sequenceDiagram
    autonumber
    actor V as ผู้ตรวจสอบ
    participant B as เบราว์เซอร์ (/verify)
    participant A as API (Vercel)
    participant C as CertificateRegistry (Sepolia)
    participant S as Supabase Storage

    V->>B: เลือกไฟล์ PDF / รูป / ZIP (ไม่เกิน 10 ไฟล์)
    B->>B: แตก ZIP, ตรวจชนิดด้วย magic bytes, SHA-256 ทุกไฟล์
    B->>B: อ่าน QR (jsQR) หรือรหัสที่พิมพ์ในใบ, render PDF (pdf.js)
    B->>A: POST { doc_hashes, ids, turnstile } ครั้งเดียว
    A->>C: verifyByHash(ทุก hash) + verify(ทุก id)
    A-->>B: { hashes[], ids[] } พร้อมตั๋วขอต้นฉบับ
    alt hash อยู่บนเชน
        B-->>V: ไฟล์ต้นฉบับ — ตรา ✅ / ❌ / ⚠️ ตามเชน
    else hash ไม่อยู่ แต่ QR ชี้ใบที่มีจริง
        B->>A: POST /api/original-file { doc_hash, ticket }
        A->>S: อ่านไฟล์ต้นฉบับ
        A-->>B: ไบต์ของไฟล์
        B->>B: SHA-256 ของต้นฉบับต้องตรงกับ chain.doc_hash ก่อนใช้เทียบ
        B->>B: เทียบข้อความ (PDF) + วางภาพให้ตรงด้วยมุม QR แล้วเทียบทั้งหน้าและทีละบรรทัดที่พิมพ์ไว้
        B-->>V: เนื้อหาตรงกับต้นฉบับ / ใกล้เคียงต้นฉบับ NN% / ⚠ ไม่ตรงกับต้นฉบับ พร้อมภาพเทียบ (ไม่มีตรา ✅)
    else ไม่พบทั้ง hash และ QR
        B-->>V: ❓ ไม่พบข้อมูล
    end
```

## 5. Sequence: เพิกถอนใบรับรอง

```mermaid
%% file: sequence-revoke
sequenceDiagram
    autonumber
    actor I as ผู้ออกใบรับรอง หรือผู้ดูแลสถาบัน
    participant W as เว็บ
    participant A as API (Vercel)
    participant DB as Supabase Postgres
    participant C as CertificateRegistry (Sepolia)
    participant M as Resend (อีเมล)

    I->>W: "เพิกถอนใบรับรอง" + เหตุผล + ยืนยันตัวตน
    W->>A: POST /api/revoke-certificate { certificate_id, reason }
    A->>A: JWT, zod, ยืนยันตัวตนภายใน 5 นาที, สิทธิ์ (ผู้ออกที่ยังมีสิทธิ์ หรือแอดมินสถาบัน)
    A->>DB: บันทึก revoke_reason เฉพาะใบที่ยังใช้ได้
    A->>DB: reserveNonce + chain_txs (pending)
    A->>C: revokeCertificate(certUid) ด้วย system wallet
    C-->>A: receipt
    A->>DB: status = revoked, tx_hash_revoke, audit_logs, notifications
    A->>M: แจ้งผู้รับ (best-effort)
    A-->>W: ✅ เพิกถอนแล้ว
    Note over A,C: ตั้งแต่นี้ทุกการตรวจสอบได้ ❌ ถูกเพิกถอน เพราะอ่านจากเชน
```
