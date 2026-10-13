# API contract — Edge Functions (MVP)

แหล่งความจริงของ input คือ zod schema ใน `packages/shared/src/schemas.ts` — เอกสารนี้สรุปให้อ่านง่าย ถ้าไม่ตรงกัน ให้ยึด schema แล้วแก้ไฟล์นี้
เปลี่ยน contract ได้เฉพาะผ่าน PR ที่อีกฝ่าย approve

## กติการ่วม
- Request: `POST` JSON, header `Authorization: Bearer <access_token>` (ยกเว้น public)
- Response สำเร็จ: `200` + JSON ตามตาราง
- Response ผิดพลาด: status ตามตาราง + `{ "error": "<ErrorCode>" }` เท่านั้น (รายการ code: `packages/shared/src/errors.ts`, ข้อความไทย: `messages.ts`)
- 400 `invalid_input` · 401 `unauthorized` · 403 `forbidden` / `reauth_required` · 404 `not_found` · 409 `duplicate_document` / `already_revoked` / `institution_already_registered` · 429 `rate_limited` · 500 `internal_error` / `chain_tx_failed`
- CORS: อนุญาตเฉพาะ `APP_URL`
- Reauth: ฟังก์ชันที่ระบุ ✅ ต้องมี reauthentication ภายใน 5 นาที มิฉะนั้นตอบ 403 `reauth_required`

## ฟังก์ชัน

| Function | ใครเรียกได้ | Reauth | Input (schema) | Output |
|---|---|---|---|---|
| `create-wallet` | ผู้ใช้ที่ login (idempotent) | | — | `{ address }` |
| `register-institution` | `institution_admin` ที่ยังไม่มีสถาบัน | | `registerInstitutionInput` | `{ institutionId }` |
| `approve-institution` | `platform_admin`, `super_admin` | ✅ | `approveInstitutionInput` | `{ status }` |
| `issue-certificate` | `can_issue(institutionId)` + สถาบัน approved | ✅ | `issueCertificateInput` | `{ certificateId, status, txHash? }` |
| `retry-chain-tx` | ผู้ออกใบ / inst admin ของใบนั้น | | `retryChainTxInput` | `{ status, txHash? }` |
| `revoke-certificate` | ผู้ออกใบ / inst admin ของใบนั้น | ✅ | `revokeCertificateInput` | `{ status, txHash }` |
| `verify-certificate` | ทุกคน (public, 30 req/นาที/IP, Turnstile) | | `verifyCertificateInput` | `{ result: 'verified' \| 'revoked' \| 'expired' \| 'unverified', certificate? }` |
| `log-login` | ระบบเรียกหลัง login (สำเร็จ/ล้มเหลว) | | `{ email, success }` | `{ ok: true }` |

`certificate` ใน output ของ verify มีเฉพาะ: `activityName`, `institutionName`, `recipientName`, `issuedAt`, `expiresAt`, `revokedAt`, `revokeReason`, `txHashIssue`, `txHashRevoke`, `ipfsCid` — ไม่มีอีเมลหรือ id ผู้ใช้
