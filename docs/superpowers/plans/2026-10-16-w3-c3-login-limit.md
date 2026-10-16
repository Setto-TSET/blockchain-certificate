# W3 C3 — `log-login` + login rate limit

> Spec: `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` W3 C3 (2 h) and §5 row "W3–W4 auth/public":
> more than 5 failed logins in 15 minutes → 429, counted on the server, key = IP + email; error text never reveals whether an email has an account.
> Branch: `claude/w3-c3-login-limit` (from `claude/w2-chain-routes`).

## Problem

The web app calls `supabase.auth.signInWithPassword` straight from the browser (`apps/web/src/features/auth/authService.ts:52`).
The anon key is public, so anyone can call the Supabase password endpoint directly.
A counter in our API cannot stop that path. Supabase's own per-account lockout hook (Password Verification Attempt) is paid-plan only.

## Options

| | A. Login proxy + Supabase CAPTCHA (recommended) | B. Client reports to `log-login` | C. CAPTCHA only |
|---|---|---|---|
| How | `POST /api/login` checks the counter, calls Supabase with the password server-side, logs the attempt, returns the session; the web calls `supabase.auth.setSession`. Turnstile CAPTCHA turned on in Supabase Auth so the direct path needs a fresh token per attempt | Browser signs in as today, then posts the result to `log-login`; a pre-check route returns 429 | Turn on Turnstile in Supabase Auth, no counter |
| Meets spec "counted on server, 429" | Yes | Only for the honest UI | No |
| Bypass | Direct call still needs a CAPTCHA per attempt + Supabase per-IP limit | Trivial (skip the API) | — |
| Logs failed attempts reliably | Yes, real IP/UA | No | No |
| Cost | ~3 h | ~2 h | 0.5 h |

Caveat for A: Supabase sees every proxied login as coming from Vercel's IP, so its per-IP sign-in limit becomes global. 👤 must raise "Sign-ins and sign-ups" in Auth → Rate Limits (e.g. 300 / 5 min) — fine for a thesis demo.

## Plan for option A

Files:
- `apps/api/src/lib/login.ts` + `login.test.ts` — pure logic with injected deps (same pattern as `issue.ts`):
  1. `clientIp(req)`, zod `{ email, password, turnstile }`.
  2. Count failures in `login_events` where `email = lower(email) and ip = ip and success = false and created_at > now() - 15 min`; ≥ 5 → `ApiError(429, "rate_limited")`. Reuses the existing table; no new counter.
  3. Call GoTrue `signInWithPassword` with the anon key and `captchaToken`.
  4. Insert a `login_events` row (user_id on success, email, ip, user_agent, success).
  5. Failure → `401 invalid_credentials` for both wrong password and unknown email (no account enumeration). Unconfirmed email keeps today's `email_not_confirmed` path.
  6. Success → `{ access_token, refresh_token }` only.
- `apps/api/api/login.ts` — `withHandler` wrapper.
- `supabase/migrations/0004_login_events_index.sql` — index `(email, ip, created_at) where success = false`; pgTAP check that anon/authenticated still cannot read or write `login_events`.
- `apps/web/src/features/auth/authService.ts` — `signInWithPassword` posts to `${VITE_API_URL}/api/login`, then `supabase.auth.setSession`. Adds Turnstile widget token to `LoginPage.tsx` (staff login too).
- `apps/web/src/lib/messages.ts` — map `rate_limited` (text already in PROJECT_PLAN §15 catalogue) and `invalid_credentials`.
- `docs/setup-auth.md` — 👤 steps: enable CAPTCHA (Turnstile secret) in Supabase Auth; raise sign-in rate limit.
- `docs/api.md`, `DECISIONS.md` (D-024: login goes through the API proxy), `PROGRESS.md`.

Out of scope (later): new-device notification email (§11), `log-login` for the email-code step (OTP endpoint has its own Supabase limits).

Tests (vitest, fake deps):
- 5 failures then 6th attempt → 429 without calling GoTrue.
- Failures from another IP or another email do not count.
- Wrong password and unknown email both return `invalid_credentials`, and both write a failure row.
- Success writes a row with `user_id` and returns tokens only.
- Bad body → 400; missing Turnstile → 400.

Done when: `pnpm test` and `pnpm db:test` green; manual check on Supabase local — 6th wrong password in a row shows "ทำรายการถี่เกินไป".
