# W3 C2 — Institution: register, info, issue one, issued list, revoke, reauth modal

> Spec: `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` W3 C2 (9 h). PROJECT_PLAN §7 `register-institution`, §8 institution screens, §8.1–8.2, D-021 (reauth), D-024 (CAPTCHA).
> Branch: `claude/w3-c2-institution` from `claude/w3-c3-login-limit` (needs `lib/captcha`).
> Already done in W2 (do not rebuild): `approve-institution`, `issue-certificate`, `retry-chain-tx`, `revoke-certificate`, `verify-certificate`.

## Decisions to confirm (👤)

| # | Question | Recommended |
|---|---|---|
| Q1 | Evidence upload step in `/institution/register` (§8: 4 steps incl. "หลักฐาน") | **Skip for MVP** (spec stretch item 4 covers evidence docs). Wizard = 3 steps: ข้อมูล → ตรวจทาน → ส่งคำขอ |
| Q2 | Toast + `notifyResult()` (CLAUDE.md rule; PROGRESS debt says "Phase 5 with shadcn") | **Build a minimal one now** (`components/ui/Toast.tsx` + `lib/notify.ts`, no shadcn). C2 has the first non-auth mutations; C1 reuses it |
| Q3 | Issue wizard (§8: 6 steps: วิธี → ข้อมูลใบ → ผู้รับ → พรีวิว → OTP → progress) | **4 steps for MVP**: ข้อมูลใบ → ผู้รับ → ตรวจทาน → ผล. "วิธี" (single vs CSV) dropped (no batch in MVP); OTP becomes the reauth modal on the final button; preview = text summary, not a rendered PDF |
| Q4 | Revoke (§8: search → multi-select → reason → reauth) | **One certificate at a time** from the issued list (row action), reason = dropdown + "อื่น ๆ"; multi-select later |
| Q5 | Recipients | Issue to anyone by email (route already supports `unclaimed`); UI warns when the email has no account yet. Claim flow stays a stretch item |

## Work items

### 1. API `register-institution` (2 h)
- `supabase/migrations/0005_register_institution.sql`: `register_institution(p_user uuid, p_name, p_address, p_contact_email, p_website)` `security definer`, **service_role only**. One transaction:
  1. refuse if the user already owns an institution with status `pending` or `approved` (`already_registered`);
  2. insert `institutions` (`pending`), `institution_members` (owner, active), `verification_requests` (pending);
  3. `profiles.role` → `institution_admin` when it is `learner`/`educator` (bypasses `prevent_role_change` the same way other service-role writes do);
  4. insert a `notifications` row for every platform staff (`type` = existing enum value for institution requests; checked when writing).
  Returns the new institution id.
- pgTAP `0005_register_institution.test.sql`: happy path writes all 4 tables; second registration refused; anon/authenticated cannot execute; role not downgraded for staff.
- `apps/api/src/lib/institution.ts` (extend) + test: zod `{ name 1–200, address 1–500, contact_email, website? url }`, maps DB errors to `409 already_registered`.
- `apps/api/api/register-institution.ts`: `requireUser(req)` (no reauth), rate limit 3/day/user.
- `docs/api.md` section.

### 2. Web shared pieces (1.5 h)
- `lib/notify.ts` + `components/ui/Toast.tsx` (Q2): `notifyResult(result, successMessage)`; error text from `messages.ts`; `aria-live="polite"`.
- `features/auth/ReauthDialog.tsx`: native `<dialog>`; sends the email code (`sendLoginOtp`), `OtpForm` to verify (`verifyLoginOtp`) → fresh `amr` otp timestamp; **mounts `<CaptchaWidget />`** (closes the D-024 TODO). Hook `useReauth()` → `ensureReauth(): Promise<boolean>`; skips the dialog when the session's otp `amr` is < 4 min old (server limit 5 min).
- `services/certificates.ts`, `services/institutions.ts`: the only callers of `supabase` / `fetch(VITE_API_URL)` for these features (CLAUDE.md rule). API helper attaches the bearer token and returns `Result`.

### 3. Pages (5 h)
- Router: add `/institution/register` **before** `/institution/:instId` (otherwise "register" matches `:instId`). `/me/institutions` ("สถาบันของฉัน"): list memberships + status, link "ลงทะเบียนสถาบัน".
- `/institution/register` — 3-step `Wizard` (Q1). On success: toast + go to `/me/institutions` showing "รออนุมัติ".
- `/institution/:instId/info` — read institution; edit `contact_email`, `website` only (D-013, client grant); name/address read-only with a note.
- `/institution/:instId/issue` — 4-step wizard (Q3) → `ensureReauth()` → `issue-certificate` with a stable `idempotency_key` (kept in wizard state so a retry after network error does not double-issue). Status `pending`/`failed` → message + "ลองอีกครั้ง" (`retry-chain-tx`). Disabled with a notice when the institution is not `approved` (`institution_not_ready`).
- `/institution/:instId/issued` — table (ผู้รับ, กิจกรรม, วันที่ออก, สถานะ per GLOSSARY §2); RLS already limits issuers to their own; row actions: "เพิกถอน" (Q4) → reason → `ensureReauth()` → `revoke-certificate`; "ลองอีกครั้ง" for `failed`. Pagination 20/page.
- `/institution/:instId/revoke` nav item → points to the issued list filtered to revocable (no separate page in MVP).
- All copy from `GLOSSARY.md`; any missing term gets added there first.

### 4. Tests + docs (0.5 h)
- vitest: `notify`, `useReauth` skip/require logic, register wizard validation, issue wizard keeps `idempotency_key` across retry, issued list renders statuses, revoke requires reason.
- `DECISIONS.md`: D-025 (MVP cuts Q1/Q3/Q4), D-026 (minimal toast, if Q2 = yes). `PROGRESS.md`, `THESIS_MAP.md` screenshots list for Phase 6.

## Out of scope
Members/invitations, templates, batch jobs, audit page, evidence upload, notification emails, PDF download from the list (D1's `/verify/:id` link is used instead).

## Done when
`pnpm test`, `pnpm db:test` (CI) green; on Supabase local + Hardhat node: learner registers an institution → staff approves (existing route via curl/demo script) → issue one certificate with the reauth dialog → it shows ✅ ตรวจสอบแล้ว in the list → revoke → ❌ ถูกเพิกถอน.
