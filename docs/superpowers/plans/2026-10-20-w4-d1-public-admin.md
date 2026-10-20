# W4 D1 — public pages + admin approval: `/verify`, `/p/:slug`, search, `/admin/requests`

> Spec: `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` W4 D1 (9 h) + §5 row "W3–W4 auth/public": verify 30 req/min/IP + Turnstile; `/p/:slug` never shows email, address or private items; what anon sees of an institution never includes `owner_id` / `wallet_address`. PROJECT_PLAN §8 (public + admin routes), §8.1 (result popups).
> Branch: `claude/nice-darwin-d7cu8j` from `main` (`ba122bb`, after merging PR #12).

## What already exists
- `POST /api/verify-certificate` (by `id`, `cert_uid` or PDF upload; Turnstile + 30/min/IP; chain first). Returns `{ status: verified | revoked | expired | unverified, chain, certificate }`.
- `POST /api/approve-institution` (`{ institution_id, approve, reason? }`, staff + reauth). `approve: false` sets the institution to `suspended` and closes its requests.
- `/me/documents` already links to `/verify/:id`; `/me/profile` already writes `share_slug` + `visibility`.
- PR #12 (merged) adds `StatusSeal` + `SEAL_STATUS` labels for the 4 verify outcomes.

## Gaps found while planning (fix in this item)
1. `services/api.ts` refuses to call any route without a session (`unauthorized`). `/verify` is for people without an account → needs a public call.
2. Nothing serves `/p/:slug`. The `portfolio` bucket is private (D-027), so public files need signed URLs created with the service role. anon cannot do that.
3. No search function. The trigram indexes from 0002 exist but nothing uses them.
4. Admin has no UI. Staff can already read `institutions` + `verification_requests` through RLS (0001 "staff read").

## Decisions (👤 confirmed 2026-10-20: all as recommended)
| # | Question | Recommended |
|---|---|---|
| Q1 | PR #12 (home page + `StatusSeal`) | **Merge #12 first**, then build `/verify` on its `StatusSeal` / `SEAL_STATUS`. Otherwise D1 writes its own seal and the two PRs conflict in `labels.ts` and `HomePage.tsx` |
| Q2 | How `/p/:slug` gets its data | **New API route `public-portfolio`** (service role): profile public fields + certificates that are `verified`/`visibility = true` + `is_public` items with 10-minute signed URLs; 60 req/min/IP. `link_only` and `public` open; `private` → 404. No new anon grants on tables |
| Q3 | What search finds | **SQL function `search_public(q)`**, granted to anon: profiles with `visibility = 'public'` (name, university, slug) + approved institutions (name only), max 20 rows, `q` ≥ 2 characters, uses the 0002 trigram expressions. `link_only` profiles never appear |
| Q4 | Admin "reject" wording | Reject = `approve: false` with a required reason (shown to the institution later). The DB has no `rejected` status, so the row becomes `suspended` — the admin list shows it as "ไม่อนุมัติ" when it never was approved (new GLOSSARY §7 term) |

## Work items

### 1. Migration `0007_public_search.sql` (+ pgTAP) — 1 h
- `public.search_public(q text)` `security definer`, `set search_path = ''`, `stable`: returns `kind` (`person` / `institution`), `title`, `subtitle`, `slug` or `institution_id`. Profiles only when `visibility = 'public'` and `deleted_at is null` and `is_active`; institutions only when `status = 'approved'`. Never returns email, address, `owner_id`, `wallet_address`.
- `grant execute ... to anon, authenticated` (D-015 default-deny).
- pgTAP: `public` profile found by part of the name; `link_only` / `private` / deleted not found; pending institution not found; output columns contain no email/address; `q` of 1 character → 0 rows.

### 2. API — 2 h
- `apps/api/src/lib/publicPortfolio.ts` + test (injected store): slug format check (`^[a-z0-9]{10}$`) → profile by slug → `private`, deleted or inactive → 404 `not_found` → certificates where `student_id` = profile, `status in (verified)`, `visibility = true` (activity, institution name, issued date, link id) → `is_public` items (title, mime, size, created, signed URL 600 s) → response has **no** email, address, ids of other users.
- `apps/api/api/public-portfolio.ts`: `POST { slug }`, no auth, 60/min/IP, zod `.strict()`.
- `docs/api.md`.

### 3. Web — 5 h
- `services/api.ts`: `callPublicApi` / `callPublicApiForm` (no token). `services/verify.ts`, `services/publicPortfolio.ts`, `services/search.ts`, `services/admin.ts`, each with a demo-mode branch (D-028).
- `/verify`: two ways on one page — upload the original PDF, or enter the code from the certificate (`cert_uid` hex or the link id) — Turnstile widget; result card = `StatusSeal` + label/detail (GLOSSARY §2) + certificate facts (activity, recipient, institution, issued/expiry date) + "รายละเอียดทางเทคนิค" box (tx link to `VITE_CHAIN_EXPLORER`, IPFS CID, contract). Errors through `messages.ts`.
- `/verify/:id` (from QR / `/me/documents`): same result card, runs once Turnstile gives a token.
- `/p/:slug`: name, university / position, bio, skills, list of certificates (each links to `/verify/:id`), list of shared items (open = signed URL in a new tab). 404 page for unknown/private.
- Home search: one search box on `HomePage` (debounced 300 ms, min 2 characters) listing people (→ `/p/:slug`) and institutions (name only). Empty and error states.
- `/admin/requests`: pending requests (institution name, contact email, address, website, submitted date) → open one → "อนุมัติสถาบัน" or "ไม่อนุมัติ" (reason required) → reauth (`useReauth`) → result popup §8.1 → list refreshes. Shows `chain_pending` as "กำลังบันทึกลงบล็อกเชน".
- `/admin/institutions`: list with status filter (approved / pending / suspended) and "ระงับสถาบัน" on approved ones (same route, `approve: false`).
- Routes in `app/router.tsx`; replace the two admin placeholders.

### 4. Tests + docs — 1 h
- vitest: verify page (upload, code, each status, `captcha_failed`, `file_invalid`), `/p/:slug` (renders, 404, never shows email), search (min length, debounce, both kinds), admin approve/reject (reason required, reauth called, result popup), public portfolio lib (private → 404, item URLs signed, fields allow-list).
- `DECISIONS.md` (Q1–Q4), `GLOSSARY.md` §7 new terms, `PROGRESS.md`, `docs/api.md`.

## Out of scope
Institution evidence documents (§12.6), admin users page, email on approve/reject, institution public page, search paging, verify by QR camera scan.

## Done when
`pnpm test` + CI `db` green; on Supabase local: search finds a `public` learner and an approved institution but not a `link_only` learner; `/p/<slug>` of a `link_only` learner shows certificates + shared items and no email; a `private` slug → 404; staff approves a pending institution and rejects another with a reason; `/verify/:id` of an issued certificate shows "ตรวจสอบแล้ว" (needs a local chain: Hardhat node + `init-chain`, or the verify call is covered by unit tests only — say which in the PR).
