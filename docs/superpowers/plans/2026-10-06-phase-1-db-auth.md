# Phase 1 — Database + Auth + OTP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Supabase schema with RLS and storage, Thai email-OTP auth, seed data, and a React shell. In the shell a user can register through a 5-step wizard, log in with password plus a 6-digit email code, and land in a role-guarded zone layout.

**Architecture:**
- **Database.** Two SQL migrations under `supabase/migrations/` are tested with pgTAP (`supabase test db`) on a local Supabase stack (Docker) and in CI.
- **Client privileges.** Clients get only the minimum write access: column-level `GRANT`s plus RLS. Every privileged write goes through `apps/api` with the service role (D-010).
- **Frontend.** `apps/web` uses a single `AuthProvider` (Context + TanStack Query) and route guards.
- **Login-code state.** Whether the second step is done is derived from the JWT `amr` claim, not from sessionStorage (D-011).
- **Supabase access.** Components never touch Supabase. They call `features/auth/authService.ts`.

**Tech Stack:** Supabase CLI (local stack + pgTAP), PostgreSQL 17, `@supabase/supabase-js` v2, React 19, React Router 7 (`react-router-dom`), TanStack Query 5, zod 4, Tailwind v4, Vitest + Testing Library + jsdom, tsx.

## Global Constraints

- Node 22 (`.nvmrc`), pnpm 10.34.6 (`packageManager`). Run commands from the repo root `D:\Blockchain Certificate\.claude\worktrees\blockchain-certificate-glossary-2e5d11` unless the step says otherwise.
- TypeScript `strict`, **no `any`** (CLAUDE.md). Code, identifiers, and commits are in English with Conventional Commits. UI text is Thai.
- **Every Thai UI string must use `GLOSSARY.md` terms:**
  - "ใบรับรอง" (never "เกียรติบัตร")
  - "รหัสยืนยัน 6 หลัก" (never "OTP" in UI text)
  - "การยืนยัน 2 ขั้นตอน" (never "2FA")
  - "ยืนยันตัวตน"
  - "ตรวจสอบ"
  - Call the user "คุณ" and the system "ระบบ".
  - No "!" except on the welcome screen after a successful registration.
  - Button labels state the outcome.
- **Design rules (`DESIGN_SYSTEM.md`):**
  - Use tokens only. No hex colours in components (email HTML templates are the only exception: email clients need inline colours).
  - Never use status colours (`seal`/`void`/`amber`) outside document status.
  - Primary button is solid `ink`. Secondary button is outlined.
  - Body text ≥16px, Thai line-height ≥1.65, visible keyboard focus, tap targets ≥44px (`min-h-11`).
- Components never import `lib/supabase` — only `features/auth/authService.ts` does.
- All user-facing errors are machine codes resolved through `msgOf(code)` in `apps/web/src/lib/messages.ts`.
- Never commit `.env*` (except `.env.example`) or keys. Agents never run `pnpm -C contracts gen-wallets` and never print secrets.
- **Every commit message ends with exactly:**
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
- Shell for redirection (`>`): use **Bash (Git Bash)**, never PowerShell. PowerShell writes UTF‑16.
- Generated file `apps/web/src/types/database.ts` is only ever written by `pnpm db:types`; never hand-edit it.

## Prerequisites

- 👤 **Docker Desktop running** (local Supabase for Tasks 1–4, and local Mailpit to read code emails during frontend work). Check with `docker info`. If it cannot run, Tasks 1–2 are verified only by CI (push, then read the `db` job), and Task 2 Step 8 (types) must wait for Docker.
- Phase 0 code tasks are done (HEAD at or after `de22d03`).
- Phase 0 Task 8 (👤 accounts, `.env`, `supabase link`) is needed **only** for Task 12.

## File Map

| File | Responsibility | Task |
|---|---|---|
| `package.json`, `pnpm-workspace.yaml` | `supabase` CLI devDependency + `db:*` scripts | 1 |
| `supabase/migrations/0001_init.sql` | enums, core tables, helper functions, RLS, signup trigger, client grants | 1 |
| `supabase/tests/0001_init.test.sql` | pgTAP: trigger + RLS + grants matrix | 1 |
| `.github/workflows/ci.yml` | new `db` job: start stack, `supabase test db`, types drift check | 1, 2 |
| `supabase/migrations/0002_extensions.sql` | §12 tables, consent/2FA columns, SQL functions, trigram indexes, storage buckets | 2 |
| `supabase/tests/0002_extensions.test.sql` | pgTAP for 0002 | 2 |
| `apps/web/src/types/database.ts` | generated DB types | 2 |
| `supabase/config.toml`, `supabase/templates/*.html`, `docs/setup-auth.md` | local auth settings, Thai code emails, Dashboard checklist | 3 |
| `apps/api/scripts/seed.ts` (+ `apps/api/package.json`, `tsconfig.json`) | idempotent seed: super_admin (+ `--dev` sample data) | 4 |
| `apps/web/vite.config.ts`, `index.html`, `src/index.css`, `src/vite-env.d.ts`, `src/test/setup.ts` | env dir, test runner, tokens, fonts | 5 |
| `apps/web/src/lib/{supabase,messages,labels}.ts` | client, error catalogue, role labels | 5 |
| `apps/web/src/components/ui/{Button,TextField,FormError,OtpInput}.tsx`, `components/{FullPageLoading,PlaceholderPage,StatusPage}.tsx` | shared UI primitives | 5, 8 |
| `apps/web/src/features/auth/{session,authService}.ts` | pure auth rules / Supabase calls | 6 |
| `apps/web/src/features/auth/{useAuth,guards}.tsx` | AuthProvider + route guards | 6 |
| `apps/web/src/app/{nav.ts,ZoneLayout.tsx,router.tsx}`, `src/main.tsx`, `features/public/HomePage.tsx` | route table, 3 zone layouts, placeholders | 7 |
| `apps/web/src/components/wizard/Wizard.tsx`, `features/auth/{OtpForm,AuthCard}.tsx` | wizard + code entry | 8 |
| `apps/web/src/features/auth/register/{registerSteps.tsx,RegisterPage.tsx,validation.ts}` | `/register` 5-step wizard | 9 |
| `apps/web/src/features/auth/{LoginPage,LoginOtpPage}.tsx` | `/login`, `/admin/login`, `/login/otp` | 10 |
| `docs/database.md`, `DECISIONS.md`, `PROJECT_PLAN.md`, `WORKFLOW.md`, `GLOSSARY.md`, `PROGRESS.md` | ER diagram + records of every deviation | 11 |

---

### Task 1: Core schema migration (0001) with RLS tests and CI db job

**Files:**
- Modify: `package.json`, `pnpm-workspace.yaml`, `.github/workflows/ci.yml`
- Create: `supabase/migrations/0001_init.sql`, `supabase/tests/0001_init.test.sql`

**Interfaces:**
- Consumes: `supabase/config.toml` from Phase 0.
- Produces:
  - SQL functions used by later tasks and phases: `public.my_role()`, `public.is_platform_staff()`, `public.my_member_role(uuid)`, `public.is_inst_admin(uuid)`, `public.can_issue(uuid)`. `my_role` replaces the spec's `current_role`, which is a reserved word in Postgres.
  - Trigger `on_auth_user_created`.
  - Root scripts `db:start`, `db:stop`, `db:reset`, `db:test`, `db:types`.

**Security fixes vs PROJECT_PLAN §5 (record in DECISIONS D-010 in Task 11):**
1. The signup trigger whitelists `learner`/`educator`. In §5 a user could pass `role: super_admin` in signup metadata.
2. Client writes are limited by column `GRANT`s. Before, a user could edit their own `role`, `is_active`, and `email`. An institution admin could set its own `status = 'approved'`.
3. Staff policies are `select` only. Staff mutations go through API routes (§7 already defines them). Before, a `platform_admin` could promote itself to `super_admin`.
4. The `audit_logs` institution policy guards the `::uuid` cast with `CASE`. Before, it raised a cast error on rows whose `target_id` is not a uuid.
5. The `profiles` "public read visible" and `portfolio_items` "public read" policies are dropped for now. They exposed email/address and private users' items. The proper public view and slug lookup come in Phase 7.

- [ ] **Step 1: Add the Supabase CLI as a pinned root devDependency**

Run:
```bash
pnpm add -Dw supabase
```
Append to `pnpm-workspace.yaml` (pnpm 10 blocks install scripts unless allowed; the CLI downloads its binary in postinstall):
```yaml
onlyBuiltDependencies:
  - supabase
```
Run `pnpm install` again, then `pnpm exec supabase --version` → prints a version.

In root `package.json` `scripts`, add:
```json
"db:start": "supabase start",
"db:stop": "supabase stop",
"db:reset": "supabase db reset",
"db:test": "supabase test db",
"db:types": "supabase gen types typescript --local --schema public > apps/web/src/types/database.ts"
```

- [ ] **Step 2: Write the failing pgTAP test**

Create `supabase/tests/0001_init.test.sql`:
```sql
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ===== fixtures (run as postgres) =====
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '{"role":"learner","first_name":"A"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local', '{"role":"educator","first_name":"B"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'c@test.local', '{"role":"super_admin","first_name":"C"}'),
  ('00000000-0000-0000-0000-0000000000d4', 'd@test.local', '{"role":"educator","first_name":"D"}'),
  ('00000000-0000-0000-0000-0000000000e5', 'e@test.local', '{"first_name":"E"}');
update public.profiles set role = 'platform_admin' where id = '00000000-0000-0000-0000-0000000000e5';

insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'Inst One', 'Bangkok', 'approved'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d4', 'Inst Two', 'Bangkok', 'pending');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'owner', 'active'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'member', 'active');
insert into public.audit_logs (action, target_type, target_id) values
  ('approve', 'institution', '10000000-0000-0000-0000-000000000001'),
  ('issue', 'certificate', 'not-a-uuid');

-- ===== signup trigger =====
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'learner', 'signup as learner');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'), 'educator', 'signup as educator');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), 'learner', 'super_admin in signup metadata is ignored');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'a@test.local', 'email copied from auth.users');

-- ===== learner A =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'A sees only own profile');
select lives_ok($$update public.profiles set first_name = 'AA' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'A edits own name');
select is((select first_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'AA', 'name saved');
select throws_ok($$update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change own role');
select throws_ok($$update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change is_active');
select throws_ok($$update public.profiles set last_seen_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change last_seen_at');
select throws_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot delete profile');
select throws_ok($$select * from public.wallets$$, '42501', null, 'A cannot read wallets');
select throws_ok($$insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash) values ('x', '10000000-0000-0000-0000-000000000001', 'x', 'x')$$, '42501', null, 'A cannot insert certificates');
select throws_ok($$insert into public.notifications (user_id, type, title) values ('00000000-0000-0000-0000-0000000000a1', 'cert_issued', 'x')$$, '42501', null, 'A cannot insert notifications');
select is((select count(*)::int from public.institutions), 1, 'A sees approved institution only');
select lives_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')$$, 'A requests to join approved institution');
select throws_ok($$insert into public.institution_members (institution_id, user_id, member_role) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'owner')$$, '42501', null, 'A cannot pick own member_role');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'A cannot join pending institution');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c3')$$, '42501', null, 'A cannot enrol someone else');
select is((select count(*)::int from public.audit_logs), 0, 'A sees no audit logs');

-- ===== plain member B =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'plain member sees only own profile');
update public.institutions set name = 'Hacked' where id = '10000000-0000-0000-0000-000000000001';
select is((select name from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 'Inst One', 'plain member cannot edit institution');

-- ===== institution owner D =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 3, 'owner sees own + member + pending requester profiles');
select is((select count(*)::int from public.institution_members where institution_id = '10000000-0000-0000-0000-000000000001'), 3, 'owner sees all membership rows');
select lives_ok($$update public.institutions set name = 'Inst One Renamed' where id = '10000000-0000-0000-0000-000000000001'$$, 'owner edits institution info');
select is((select name from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 'Inst One Renamed', 'institution info saved');
select throws_ok($$update public.institutions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002'$$, '42501', null, 'owner cannot approve own institution');
select throws_ok($$update public.institution_members set member_role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000b2'$$, '42501', null, 'member management goes through API');
select lives_ok($$select count(*) from public.audit_logs$$, 'non-uuid target_id does not break the policy');
select is((select count(*)::int from public.audit_logs), 1, 'owner sees own institution audit rows only');

-- ===== platform staff E =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 5, 'staff reads all profiles');
select is((select count(*)::int from public.audit_logs), 2, 'staff reads all audit rows');
select throws_ok($$update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000e5'$$, '42501', null, 'staff cannot change roles directly');
select throws_ok($$update public.institutions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002'$$, '42501', null, 'staff approval goes through API');

-- ===== anonymous =====
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.profiles), 0, 'anon reads no profiles');
select is((select count(*)::int from public.institutions), 1, 'anon reads approved institutions');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'anon cannot write');
reset role;

select * from finish();
rollback;
```

- [ ] **Step 3: Start the stack and watch the test fail**

Run:
```bash
pnpm db:start
pnpm db:test
```
Expected: FAIL (`relation "public.profiles" does not exist`).

- [ ] **Step 4: Write the migration**

Create `supabase/migrations/0001_init.sql`:
```sql
-- 0001_init.sql — core schema, helpers, RLS, signup trigger, client privileges
-- Source: PROJECT_PLAN.md §5. Differences are recorded in DECISIONS.md D-010.

-- ===== ENUMS =====
create type public.user_role as enum ('learner','educator','institution_admin','platform_admin','super_admin');
create type public.education_level as enum ('secondary','higher','other');
create type public.member_role as enum ('owner','admin','issuer','member');
create type public.member_status as enum ('pending','active','removed');
create type public.cert_status as enum ('pending','verified','revoked','failed');
create type public.inst_status as enum ('pending','approved','suspended');
create type public.profile_visibility as enum ('public','link_only','private');
create type public.notif_type as enum (
  'cert_issued','cert_revoked','institution_approved','institution_rejected',
  'institution_suspended','new_verification_request','login_new_device','account_deleted',
  'invited_to_institution','join_request','join_approved','member_role_changed','issue_failed'
);

-- ===== TABLES =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null,
  email text not null,
  first_name text,
  last_name text,
  avatar_url text,
  address text,
  bio text,
  skills text[] default '{}',
  university text,
  education_level public.education_level,
  position text,
  visibility public.profile_visibility not null default 'link_only',
  share_slug text unique,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  name text not null,
  contact_email text,
  address text not null,
  website text,
  logo_url text,
  status public.inst_status not null default 'pending',
  wallet_address text unique,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

create table public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role public.member_role not null default 'member',
  status public.member_status not null default 'pending',
  department text,
  invited_by uuid references public.profiles(id),
  joined_at timestamptz,
  created_at timestamptz default now(),
  unique (institution_id, user_id)
);
create index on public.institution_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null unique,
  member_role public.member_role not null default 'member',
  email text,
  max_uses int default 1,
  used_count int default 0,
  expires_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  address text not null unique,
  encrypted_private_key text not null,
  created_at timestamptz default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  cert_uid text not null unique,
  institution_id uuid not null references public.institutions(id),
  issued_by uuid references public.profiles(id),
  student_id uuid references public.profiles(id),
  student_email text,
  activity_name text not null,
  description text,
  doc_hash text not null,
  ipfs_cid text,
  file_url text,
  mime_type text,
  status public.cert_status not null default 'pending',
  tx_hash_issue text,
  tx_hash_revoke text,
  revoke_reason text,
  issued_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz default now()
);
create index on public.certificates (student_id);
create index on public.certificates (institution_id);
create index on public.certificates (doc_hash);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  title text,
  file_url text not null,
  mime_type text,
  doc_hash text,
  is_public boolean default true,
  created_at timestamptz default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  status public.inst_status not null default 'pending',
  note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.notif_type not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  email_sent boolean not null default false,
  created_at timestamptz default now()
);
create index on public.notifications (user_id, is_read, created_at desc);

create table public.login_events (
  id bigserial primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  email text,
  ip inet,
  user_agent text,
  success boolean not null,
  created_at timestamptz default now()
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  meta jsonb,
  created_at timestamptz default now()
);

-- ===== HELPERS (security definer: read past RLS; empty search_path) =====
create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('platform_admin','super_admin') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_member_role(inst uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select member_role from public.institution_members
  where institution_id = inst and user_id = auth.uid() and status = 'active'
$$;

create or replace function public.is_inst_admin(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin'), false)
$$;

create or replace function public.can_issue(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin','issuer'), false)
$$;

-- ===== SIGNUP TRIGGER: profile from metadata; only learner/educator may self-register =====
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, role, email, first_name, last_name, university, education_level, position)
  values (
    new.id,
    case when meta->>'role' = 'educator' then 'educator'::public.user_role else 'learner'::public.user_role end,
    new.email,
    nullif(meta->>'first_name', ''),
    nullif(meta->>'last_name', ''),
    nullif(meta->>'university', ''),
    case when meta->>'education_level' in ('secondary','higher','other')
      then (meta->>'education_level')::public.education_level end,
    nullif(meta->>'position', '')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;
alter table public.invitations enable row level security;
alter table public.wallets enable row level security;
alter table public.certificates enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.verification_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.login_events enable row level security;
alter table public.audit_logs enable row level security;

-- profiles (public profile access: Phase 7 view + slug function)
create policy "own read" on public.profiles for select using (id = auth.uid());
create policy "own update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "inst admin read members" on public.profiles for select
  using (exists (select 1 from public.institution_members m
                 where m.user_id = profiles.id and public.is_inst_admin(m.institution_id)));
create policy "staff read" on public.profiles for select using (public.is_platform_staff());

-- institutions (insert/approve/suspend: API routes)
create policy "public read approved" on public.institutions for select using (status = 'approved');
create policy "member read" on public.institutions for select using (public.my_member_role(id) is not null);
create policy "inst admin update" on public.institutions for update
  using (public.is_inst_admin(id)) with check (public.is_inst_admin(id));
create policy "staff read" on public.institutions for select using (public.is_platform_staff());

-- institution_members (admin changes: API manage-member / accept-invitation)
create policy "self read" on public.institution_members for select using (user_id = auth.uid());
create policy "inst admin read" on public.institution_members for select using (public.is_inst_admin(institution_id));
create policy "self request join" on public.institution_members for insert
  with check (user_id = auth.uid() and status = 'pending' and member_role = 'member'
              and exists (select 1 from public.institutions i where i.id = institution_id and i.status = 'approved'));
create policy "staff read" on public.institution_members for select using (public.is_platform_staff());

-- invitations (create/accept: API routes)
create policy "inst admin read" on public.invitations for select using (public.is_inst_admin(institution_id));

-- wallets: no policy and no privilege — service role only

-- certificates (writes: API routes)
create policy "student read own" on public.certificates for select using (student_id = auth.uid());
create policy "issuer read own issued" on public.certificates for select using (issued_by = auth.uid());
create policy "inst admin read all" on public.certificates for select using (public.is_inst_admin(institution_id));
create policy "staff read" on public.certificates for select using (public.is_platform_staff());

-- portfolio_items (insert: API upload-file with scanning; public read: Phase 7)
create policy "own read" on public.portfolio_items for select using (student_id = auth.uid());
create policy "own update" on public.portfolio_items for update using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "own delete" on public.portfolio_items for delete using (student_id = auth.uid());

-- verification_requests
create policy "inst admin read" on public.verification_requests for select using (public.is_inst_admin(institution_id));
create policy "staff read" on public.verification_requests for select using (public.is_platform_staff());

-- notifications (insert: service role)
create policy "own read" on public.notifications for select using (user_id = auth.uid());
create policy "own mark read" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- login_events
create policy "staff read" on public.login_events for select using (public.is_platform_staff());

-- audit_logs (CASE guards the uuid cast for non-institution rows)
create policy "staff read" on public.audit_logs for select using (public.is_platform_staff());
create policy "inst admin read own" on public.audit_logs for select
  using (target_type = 'institution'
         and public.is_inst_admin(case when target_type = 'institution' then target_id::uuid end));

-- ===== CLIENT PRIVILEGES: closed by default, open column by column =====
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select on public.wallets, public.login_events from anon, authenticated;
grant select on public.login_events to authenticated;  -- RLS limits to staff

grant update (first_name, last_name, avatar_url, address, bio, skills, university,
              education_level, position, visibility, share_slug)
  on public.profiles to authenticated;
grant update (name, contact_email, address, website, logo_url) on public.institutions to authenticated;
grant insert (institution_id, user_id, department) on public.institution_members to authenticated;
grant update (title, is_public), delete on public.portfolio_items to authenticated;
grant update (is_read) on public.notifications to authenticated;
```

- [ ] **Step 5: Apply and run the tests**

Run:
```bash
pnpm db:reset
pnpm db:test
```
Expected: `0001_init.test.sql .. ok`, `All tests successful.`

If one assertion fails, fix the migration, not the test. A changed test needs a reason in the commit body. Stop after 3 attempts at the same failure (CLAUDE.md rule 5).

- [ ] **Step 6: Add the CI db job**

In `.github/workflows/ci.yml`, add a second job under `jobs:`. Keep the existing `check` job unchanged:
```yaml
  db:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm db:start
      - run: pnpm db:test
```

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-workspace.yaml pnpm-lock.yaml supabase/migrations/0001_init.sql supabase/tests/0001_init.test.sql .github/workflows/ci.yml
git commit -m "feat(db): core schema, RLS and column grants with pgTAP tests" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Extensions migration (0002), storage buckets, generated types

**Files:**
- Create: `supabase/migrations/0002_extensions.sql`, `supabase/tests/0002_extensions.test.sql`, `apps/web/src/types/database.ts` (generated)
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - `profiles` columns `consent_at`, `consent_version`, `deleted_at`, `two_factor_enabled`, `notify_email`.
  - Signup metadata key `consent_version`, read by the trigger.
  - `public.reserve_nonce() returns bigint` and `public.check_rate_limit(p_key text, p_limit int, p_window interval) returns boolean`. Both are service role only.
  - Buckets `avatars`, `logos`, `portfolio`, `certificates`, `institution-docs`, `templates`.
  - TS type `Database` exported from `apps/web/src/types/database.ts`.

- [ ] **Step 1: Write the failing test**

Create `supabase/tests/0002_extensions.test.sql`:
```sql
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '{"role":"learner","consent_version":"v1"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'c@test.local', '{"role":"learner"}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000c3';
insert into public.system_wallet_state (address, next_nonce) values ('0xabc', 7);

select isnt((select consent_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), null, 'consent time recorded');
select is((select consent_version from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'v1', 'consent version recorded');
select is((select consent_at from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), null, 'no consent without version');
select is((select count(*)::int from storage.buckets where id in ('avatars','logos','portfolio','certificates','institution-docs','templates')), 6, 'six buckets exist');
select is((select public from storage.buckets where id = 'institution-docs'), false, 'institution-docs is private');
select is((select count(*)::int from public.system_config), 5, 'config defaults seeded');
select has_index('public', 'profiles', 'profiles_name_trgm', 'name search index');
select has_index('public', 'institutions', 'institutions_name_trgm', 'institution search index');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.reserve_nonce()$$, '42501', null, 'learner cannot reserve nonce');
select throws_ok($$select public.check_rate_limit('x', 1, interval '1 minute')$$, '42501', null, 'learner cannot touch rate limits');
select is((select count(*)::int from public.system_config), 0, 'learner cannot read config');
select lives_ok($$update public.profiles set notify_email = false, two_factor_enabled = true where id = '00000000-0000-0000-0000-0000000000a1'$$, 'learner edits own preferences');
select throws_ok($$update public.profiles set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'soft delete goes through API');
select throws_ok($$update public.profiles set consent_at = null where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'consent is not client-editable');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('portfolio', '00000000-0000-0000-0000-0000000000a1/x.pdf')$$, '42501', null, 'no direct upload to storage');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select is((select count(*)::int from public.system_config), 5, 'staff reads config');
select throws_ok($$update public.system_config set value = '1' where key = 'wallet_min_eth'$$, '42501', null, 'config writes go through API');

reset role;
set local role service_role;
select is(public.reserve_nonce(), 7::bigint, 'first reserved nonce');
select is(public.reserve_nonce(), 8::bigint, 'nonce increments');
select is(public.check_rate_limit('k', 2, interval '1 minute'), true, 'call 1 allowed');
select is(public.check_rate_limit('k', 2, interval '1 minute'), true, 'call 2 allowed');
select is(public.check_rate_limit('k', 2, interval '1 minute'), false, 'call 3 blocked');
reset role;

select * from finish();
rollback;
```

- [ ] **Step 2: Run to see it fail**

Run: `pnpm db:test`. Expected: `0002_extensions.test.sql` FAILS (`relation "public.system_wallet_state" does not exist`). `0001` still passes.

- [ ] **Step 3: Write the migration**

Create `supabase/migrations/0002_extensions.sql`:
```sql
-- 0002_extensions.sql — §12 tables, consent/2FA columns, SQL functions (§15.4), search indexes, storage buckets
-- Differences from PROJECT_PLAN.md: DECISIONS.md D-010.

-- ===== profiles: consent, soft delete, notification + 2FA preferences (§12.7, §11.3, §10.1) =====
alter table public.profiles
  add column consent_at timestamptz,
  add column consent_version text,
  add column deleted_at timestamptz,
  add column two_factor_enabled boolean not null default false,
  add column notify_email boolean not null default true;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, role, email, first_name, last_name, university, education_level, position,
                               consent_version, consent_at)
  values (
    new.id,
    case when meta->>'role' = 'educator' then 'educator'::public.user_role else 'learner'::public.user_role end,
    new.email,
    nullif(meta->>'first_name', ''),
    nullif(meta->>'last_name', ''),
    nullif(meta->>'university', ''),
    case when meta->>'education_level' in ('secondary','higher','other')
      then (meta->>'education_level')::public.education_level end,
    nullif(meta->>'position', ''),
    nullif(meta->>'consent_version', ''),
    case when nullif(meta->>'consent_version', '') is not null then now() end
  );
  return new;
end $$;

-- ===== certificates: §12.5 fields =====
alter type public.cert_status add value 'unclaimed';
create type public.cert_category as enum ('activity','academic','training','skill','award','other');

alter table public.certificates
  add column template_id uuid,
  add column category public.cert_category default 'other',
  add column expires_at timestamptz,
  add column metadata jsonb default '{}',
  add column visibility boolean not null default true,
  add column contract_address text,
  add column idempotency_key uuid unique,
  add column claimed_at timestamptz;

-- ===== certificate templates =====
create table public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  background_url text,
  layout jsonb not null,
  signature_url text,
  signer_name text,
  signer_title text,
  is_default boolean default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
alter table public.certificates
  add constraint fk_template foreign key (template_id) references public.certificate_templates(id);

-- ===== institution docs (§12.6) =====
create table public.institution_docs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  doc_type text not null,
  file_url text not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
alter table public.verification_requests add column reject_reason text;

-- ===== batch issue jobs (§12.2) =====
create type public.job_status as enum ('queued','running','done','failed','partial');
create table public.issue_jobs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  template_id uuid references public.certificate_templates(id),
  created_by uuid references public.profiles(id),
  total int not null default 0,
  done int not null default 0,
  failed int not null default 0,
  status public.job_status not null default 'queued',
  created_at timestamptz default now(),
  finished_at timestamptz
);
create table public.issue_job_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.issue_jobs(id) on delete cascade,
  row_no int,
  recipient_name text,
  recipient_email text,
  activity_name text,
  description text,
  expires_at timestamptz,
  certificate_id uuid references public.certificates(id),
  status public.job_status not null default 'queued',
  error text
);

-- ===== chain transactions + nonce lock row (§12.3) =====
create type public.tx_status as enum ('pending','confirmed','failed');
create table public.chain_txs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  ref_id uuid,
  tx_hash text unique,
  nonce bigint,
  status public.tx_status not null default 'pending',
  gas_used bigint,
  error text,
  attempts int default 0,
  created_at timestamptz default now(),
  confirmed_at timestamptz
);
create table public.system_wallet_state (
  id int primary key default 1 check (id = 1),
  address text not null,
  next_nonce bigint not null default 0,
  last_balance_wei numeric,
  balance_checked_at timestamptz
);

-- ===== rate limits + system config =====
create table public.rate_limits (
  key text primary key,
  count int not null default 0,
  window_start timestamptz not null default now()
);
create table public.system_config (
  key text primary key,
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz default now()
);
insert into public.system_config (key, value) values
  ('contract_address', '""'), ('contract_version', '"1"'), ('wallet_min_eth', '0.05'),
  ('verify_rate_limit_per_min', '30'), ('portfolio_quota_mb', '500');

-- ===== RLS (writes for templates/docs/config are opened in the Phase that builds them) =====
alter table public.certificate_templates enable row level security;
create policy "inst member read" on public.certificate_templates for select using (public.my_member_role(institution_id) is not null);

alter table public.institution_docs enable row level security;
create policy "inst admin read" on public.institution_docs for select using (public.is_inst_admin(institution_id));
create policy "staff read" on public.institution_docs for select using (public.is_platform_staff());

alter table public.issue_jobs enable row level security;
alter table public.issue_job_items enable row level security;
create policy "issuer read own job" on public.issue_jobs for select
  using (created_by = auth.uid() or public.is_inst_admin(institution_id));
create policy "job items read" on public.issue_job_items for select
  using (exists (select 1 from public.issue_jobs j
                 where j.id = job_id and (j.created_by = auth.uid() or public.is_inst_admin(j.institution_id))));

alter table public.chain_txs enable row level security;
create policy "staff read" on public.chain_txs for select using (public.is_platform_staff());
alter table public.system_wallet_state enable row level security;
alter table public.rate_limits enable row level security;
alter table public.system_config enable row level security;
create policy "staff read" on public.system_config for select using (public.is_platform_staff());

-- ===== privileges (re-assert closed default for the new tables) =====
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select on public.system_wallet_state, public.rate_limits from anon, authenticated;
grant update (first_name, last_name, avatar_url, address, bio, skills, university,
              education_level, position, visibility, share_slug, two_factor_enabled, notify_email)
  on public.profiles to authenticated;
grant update (name, contact_email, address, website, logo_url) on public.institutions to authenticated;
grant insert (institution_id, user_id, department) on public.institution_members to authenticated;
grant update (title, is_public), delete on public.portfolio_items to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- ===== SQL functions (§15.4) — service role only =====
create or replace function public.reserve_nonce() returns bigint
language sql security definer set search_path = '' as $$
  update public.system_wallet_state set next_nonce = next_nonce + 1 where id = 1
  returning next_nonce - 1;
$$;

create or replace function public.check_rate_limit(p_key text, p_limit int, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  insert into public.rate_limits as r (key, count, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    count = case when r.window_start < now() - p_window then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end;
  select count <= p_limit into ok from public.rate_limits where key = p_key;
  return ok;
end $$;

revoke execute on function public.reserve_nonce() from public, anon, authenticated;
revoke execute on function public.check_rate_limit(text, int, interval) from public, anon, authenticated;
grant execute on function public.reserve_nonce() to service_role;
grant execute on function public.check_rate_limit(text, int, interval) to service_role;

-- ===== search (§12.9) — Phase 7 queries must use the same expressions =====
create extension if not exists pg_trgm with schema extensions;
create index profiles_name_trgm on public.profiles
  using gin ((coalesce(first_name, '') || ' ' || coalesce(last_name, '')) extensions.gin_trgm_ops);
create index institutions_name_trgm on public.institutions using gin (name extensions.gin_trgm_ops);

-- ===== storage buckets (§5). No storage.objects policies: every upload goes through apps/api
-- (scan first, §12.13); private files are served with signed URLs. =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, '{image/png,image/jpeg,image/webp}'),
  ('logos', 'logos', true, 2097152, '{image/png,image/jpeg,image/webp}'),
  ('portfolio', 'portfolio', true, 10485760, '{application/pdf,image/png,image/jpeg}'),
  ('certificates', 'certificates', true, 10485760, '{application/pdf}'),
  ('institution-docs', 'institution-docs', false, 10485760, '{application/pdf,image/png,image/jpeg}'),
  ('templates', 'templates', true, 5242880, '{image/png,image/jpeg}')
on conflict (id) do nothing;
```

Note: SVG is left out of `logos` on purpose. An SVG served from a public bucket can carry script (XSS).

- [ ] **Step 4: Apply and run all DB tests**

Run:
```bash
pnpm db:reset
pnpm db:test
```
Expected: both files `ok`, `All tests successful.`

- [ ] **Step 5: Generate the TypeScript types (Bash, not PowerShell)**

Run:
```bash
mkdir -p apps/web/src/types && pnpm db:types && head -5 apps/web/src/types/database.ts
```
Expected: the file starts with `export type Json =`. Check with `grep -n "two_factor_enabled" apps/web/src/types/database.ts`, which should print at least one line.

- [ ] **Step 6: Add the types drift check to the CI db job**

Append to the `db` job steps in `.github/workflows/ci.yml`:
```yaml
      - run: pnpm db:types
      - run: git diff --exit-code apps/web/src/types/database.ts
```

- [ ] **Step 7: Verify the web typecheck still passes**

Run: `pnpm -C apps/web typecheck`. Expected: exit 0.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/0002_extensions.sql supabase/tests/0002_extensions.test.sql apps/web/src/types/database.ts .github/workflows/ci.yml
git commit -m "feat(db): extension tables, nonce/rate-limit functions, search indexes, storage buckets" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Local auth settings, Thai code emails, Dashboard checklist

**Files:**
- Modify: `supabase/config.toml`
- Create: `supabase/templates/confirmation.html`, `supabase/templates/magic_link.html`, `supabase/templates/reauthentication.html`, `docs/setup-auth.md`

**Interfaces:**
- Produces:
  - Local auth that behaves like production: confirm email ON, code length 6, expiry 600 s, password ≥8 with letters and digits.
  - Template files that are both used locally and pasted into the Dashboard by the user in Task 12.

- [ ] **Step 1: Edit `supabase/config.toml`**

Edit these existing keys in place. Keep everything else. Note that `enable_confirmations` also appears under `[auth.sms]`: change only the one under `[auth.email]`.

| Section | Key | New value |
|---|---|---|
| `[auth]` | `site_url` | `"http://localhost:5173"` |
| `[auth]` | `additional_redirect_urls` | `["http://localhost:5173"]` |
| `[auth]` | `minimum_password_length` | `8` |
| `[auth]` | `password_requirements` | `"letters_digits"` |
| `[auth.rate_limit]` | `email_sent` | `30` (local only; lets you register repeatedly while developing) |
| `[auth.email]` | `enable_confirmations` | `true` |
| `[auth.email]` | `otp_length` | `6` |
| `[auth.email]` | `otp_expiry` | `600` |

Add after the commented `[auth.email.template.invite]` block:
```toml
[auth.email.template.confirmation]
subject = "รหัสยืนยัน 6 หลักสำหรับสมัครใช้งาน CertChain"
content_path = "./supabase/templates/confirmation.html"

[auth.email.template.magic_link]
subject = "รหัสยืนยัน 6 หลักสำหรับเข้าสู่ระบบ CertChain"
content_path = "./supabase/templates/magic_link.html"

[auth.email.template.reauthentication]
subject = "รหัสยืนยันตัวตนสำหรับทำรายการสำคัญใน CertChain"
content_path = "./supabase/templates/reauthentication.html"
```

- [ ] **Step 2: Write the three templates**

`supabase/templates/confirmation.html`:
```html
<div style="font-family:Tahoma,'Noto Sans Thai',sans-serif;line-height:1.7;color:#16283F;max-width:480px">
  <h2 style="margin:0 0 12px">ยืนยันอีเมลเพื่อสมัครใช้งาน CertChain</h2>
  <p>กรอกรหัสยืนยัน 6 หลักนี้ในหน้าสมัครใช้งาน</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;font-family:'Courier New',monospace;background:#E4E9EE;padding:12px 16px;border-radius:8px;text-align:center">{{ .Token }}</p>
  <p>รหัสมีอายุ 10 นาที หากคุณไม่ได้สมัครใช้งาน ไม่ต้องทำอะไร บัญชีจะไม่ถูกสร้าง</p>
</div>
```

`supabase/templates/magic_link.html`:
```html
<div style="font-family:Tahoma,'Noto Sans Thai',sans-serif;line-height:1.7;color:#16283F;max-width:480px">
  <h2 style="margin:0 0 12px">รหัสยืนยันสำหรับเข้าสู่ระบบ CertChain</h2>
  <p>กรอกรหัสยืนยัน 6 หลักนี้เพื่อเข้าสู่ระบบให้เสร็จ</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;font-family:'Courier New',monospace;background:#E4E9EE;padding:12px 16px;border-radius:8px;text-align:center">{{ .Token }}</p>
  <p>รหัสมีอายุ 10 นาที หากคุณไม่ได้พยายามเข้าสู่ระบบ ควรเปลี่ยนรหัสผ่านทันที</p>
</div>
```

`supabase/templates/reauthentication.html`:
```html
<div style="font-family:Tahoma,'Noto Sans Thai',sans-serif;line-height:1.7;color:#16283F;max-width:480px">
  <h2 style="margin:0 0 12px">ยืนยันตัวตนก่อนทำรายการสำคัญ</h2>
  <p>ระบบขอรหัสยืนยัน 6 หลักนี้ก่อนออกใบรับรอง เพิกถอน อนุมัติสถาบัน หรือลบบัญชี</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;font-family:'Courier New',monospace;background:#E4E9EE;padding:12px 16px;border-radius:8px;text-align:center">{{ .Token }}</p>
  <p>รหัสมีอายุ 10 นาที หากคุณไม่ได้ทำรายการนี้ ควรเปลี่ยนรหัสผ่านทันที</p>
</div>
```

- [ ] **Step 3: Write `docs/setup-auth.md`**

```markdown
# ตั้งค่า Supabase Auth บนโปรเจกต์จริง (👤 ทำใน Dashboard)

> local ใช้ค่าจาก `supabase/config.toml` อยู่แล้ว ไฟล์นี้สำหรับโปรเจกต์ `certchain-dev` บน supabase.com ให้ค่าตรงกับ local

## Authentication → Sign In / Providers → Email
- [ ] Confirm email: **เปิด**
- [ ] Email OTP Length: **6**, Email OTP Expiration: **600** วินาที
- [ ] Minimum password length: **8**, Password requirements: **Letters and digits**

## Authentication → URL Configuration
- [ ] Site URL: URL ของ `certchain-web` บน Vercel
- [ ] Redirect URLs: เพิ่ม `http://localhost:5173`

## Authentication → Emails → SMTP Settings (Resend)
- [ ] Enable custom SMTP: host `smtp.resend.com`, port `465`, user `resend`, password = `RESEND_API_KEY`
- [ ] Sender: ค่าเดียวกับ `EMAIL_FROM` ใน `.env` (ยังไม่มีโดเมน: ใช้ `onboarding@resend.dev` ส่งได้เฉพาะอีเมลเจ้าของบัญชี Resend)

## Authentication → Emails → Templates (คัดลอกทั้งไฟล์ไปวาง)
| Template | Subject | เนื้อหา |
|---|---|---|
| Confirm signup | รหัสยืนยัน 6 หลักสำหรับสมัครใช้งาน CertChain | `supabase/templates/confirmation.html` |
| Magic Link | รหัสยืนยัน 6 หลักสำหรับเข้าสู่ระบบ CertChain | `supabase/templates/magic_link.html` |
| Reauthentication | รหัสยืนยันตัวตนสำหรับทำรายการสำคัญใน CertChain | `supabase/templates/reauthentication.html` |

## ตรวจว่าใช้ได้
- [ ] สมัครด้วยอีเมลจริง → ได้อีเมลที่มีรหัส 6 หลัก (ไม่ใช่ลิงก์) ภายใน 1 นาที
```

- [ ] **Step 4: Verify locally**

Run:
```bash
pnpm db:stop
pnpm db:start
```
Expected: starts without config errors. Then:
```bash
curl -s http://127.0.0.1:54321/auth/v1/settings -H "apikey: $(pnpm exec supabase status -o env | grep '^ANON_KEY=' | cut -d= -f2- | tr -d '\"')"
```
Expected: JSON containing `"mailer_autoconfirm":false`.

- [ ] **Step 5: Commit**

```bash
git add supabase/config.toml supabase/templates docs/setup-auth.md
git commit -m "feat(auth): local auth settings, Thai code email templates, dashboard checklist" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Seed script

**Files:**
- Create: `apps/api/scripts/seed.ts`
- Modify: `apps/api/package.json`, `apps/api/tsconfig.json`, `.env.example`

**Interfaces:**
- Consumes: tables and trigger from Tasks 1–2.
- Produces:
  - `pnpm -C apps/api seed`: idempotent `super_admin` with `two_factor_enabled = true`.
  - `pnpm -C apps/api seed --dev`: two institutions (one approved, one pending), five learners, and three educators. Every dev account uses the `@certchain.test` domain.
  - `system_wallet_state` is **not** seeded here. It needs the chain nonce; Phase 2 seeds it after deploy (deviation logged in Task 11).

- [ ] **Step 1: Install deps and wire scripts**

Run:
```bash
pnpm -C apps/api add @supabase/supabase-js
pnpm -C apps/api add -D tsx
```
In `apps/api/package.json` `scripts`, add:
```json
"seed": "tsx --env-file-if-exists=../../.env scripts/seed.ts"
```
In `apps/api/tsconfig.json`, change `"include": ["api", "src"]` to `"include": ["api", "src", "scripts"]`.

Append to `.env.example`:
```
# seed (apps/api/scripts/seed.ts)
SUPER_ADMIN_EMAIL=
SUPER_ADMIN_PASSWORD=
SEED_DEV_PASSWORD=          # dev sample accounts (@certchain.test) only
```

- [ ] **Step 2: Write the script**

Create `apps/api/scripts/seed.ts`:
```ts
// Seed — idempotent; safe to run again.
//   pnpm -C apps/api seed          super_admin only (SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD)
//   pnpm -C apps/api seed --dev    + sample data (SEED_DEV_PASSWORD); local only unless --allow-remote
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`missing env ${name}`);
  return value;
}

const url = need("SUPABASE_URL");
const admin = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Meta = {
  role: "learner" | "educator";
  first_name: string;
  last_name: string;
  education_level?: "secondary" | "higher";
  university?: string;
  position?: string;
};
type IdRow = { id: string };

async function ensureUser(email: string, password: string, meta: Meta): Promise<string> {
  const found = await admin.from("profiles").select("id").eq("email", email).maybeSingle<IdRow>();
  if (found.error) throw found.error;
  if (found.data) return found.data.id;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
  if (created.error) throw created.error;
  return created.data.user.id;
}

async function promote(id: string, role: "institution_admin" | "super_admin"): Promise<void> {
  const { error } = await admin.from("profiles").update({ role, two_factor_enabled: true }).eq("id", id);
  if (error) throw error;
}

async function ensureInstitution(name: string, ownerId: string, status: "approved" | "pending"): Promise<string> {
  const found = await admin.from("institutions").select("id").eq("name", name).maybeSingle<IdRow>();
  if (found.error) throw found.error;
  if (found.data) return found.data.id;
  const inserted = await admin
    .from("institutions")
    .insert({
      name,
      owner_id: ownerId,
      address: "กรุงเทพมหานคร",
      contact_email: "contact@certchain.test",
      status,
      approved_at: status === "approved" ? new Date().toISOString() : null,
    })
    .select("id")
    .single<IdRow>();
  if (inserted.error) throw inserted.error;
  if (status === "pending") {
    const request = await admin.from("verification_requests").insert({ institution_id: inserted.data.id });
    if (request.error) throw request.error;
  }
  return inserted.data.id;
}

async function addMember(institutionId: string, userId: string, memberRole: "owner" | "issuer" | "member"): Promise<void> {
  const { error } = await admin.from("institution_members").upsert(
    { institution_id: institutionId, user_id: userId, member_role: memberRole, status: "active", joined_at: new Date().toISOString() },
    { onConflict: "institution_id,user_id" },
  );
  if (error) throw error;
}

async function seedDev(): Promise<void> {
  const host = new URL(url).hostname;
  if (!["127.0.0.1", "localhost"].includes(host) && !args.has("--allow-remote")) {
    throw new Error("--dev against a remote project needs --allow-remote");
  }
  const pw = need("SEED_DEV_PASSWORD");
  const learnerSeed: [string, string, string, "secondary" | "higher"][] = [
    ["learner1", "ธนกร", "ศรีวัฒน์", "higher"],
    ["learner2", "พิมพ์ชนก", "วงศ์ใหญ่", "higher"],
    ["learner3", "ณัฐวุฒิ", "แก้วมณี", "higher"],
    ["learner4", "กมลชนก", "บุญมา", "secondary"],
    ["learner5", "ภูริภัทร", "ทองดี", "secondary"],
  ];
  const learners: string[] = [];
  for (const [user, first, last, level] of learnerSeed) {
    learners.push(await ensureUser(`${user}@certchain.test`, pw, { role: "learner", first_name: first, last_name: last, education_level: level }));
  }
  const educatorSeed: [string, string, string, string][] = [
    ["educator1", "สมชาย", "ใจดี", "ผู้ช่วยศาสตราจารย์"],
    ["educator2", "วิไลวรรณ", "สุขสวัสดิ์", "อาจารย์"],
    ["educator3", "ประเสริฐ", "มั่นคง", "ครู"],
  ];
  const educators: string[] = [];
  for (const [user, first, last, position] of educatorSeed) {
    educators.push(await ensureUser(`${user}@certchain.test`, pw, { role: "educator", first_name: first, last_name: last, position }));
  }
  const [owner1, issuer1, owner2] = educators as [string, string, string];
  await promote(owner1, "institution_admin");
  await promote(owner2, "institution_admin");
  const inst1 = await ensureInstitution("มหาวิทยาลัยตัวอย่าง", owner1, "approved");
  const inst2 = await ensureInstitution("วิทยาลัยเทคนิคตัวอย่าง", owner2, "pending");
  await addMember(inst1, owner1, "owner");
  await addMember(inst1, issuer1, "issuer");
  for (const id of learners.slice(0, 3)) await addMember(inst1, id, "member");
  await addMember(inst2, owner2, "owner");
  console.log(`dev data ready: ${learners.length} learners, ${educators.length} educators, 2 institutions`);
}

async function main(): Promise<void> {
  const superId = await ensureUser(need("SUPER_ADMIN_EMAIL"), need("SUPER_ADMIN_PASSWORD"), {
    role: "learner",
    first_name: "ผู้ดูแลระบบ",
    last_name: "สูงสุด",
  });
  await promote(superId, "super_admin");
  console.log("super_admin ready");
  if (args.has("--dev")) await seedDev();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
```

- [ ] **Step 3: Typecheck**

Run: `pnpm -C apps/api typecheck`. Expected: exit 0.

- [ ] **Step 4: Run against local twice (idempotency check, Bash)**

Run:
```bash
eval "$(pnpm exec supabase status -o env | sed -n 's/^API_URL=/export SUPABASE_URL=/p; s/^SERVICE_ROLE_KEY=/export SUPABASE_SERVICE_ROLE_KEY=/p')"
export SUPER_ADMIN_EMAIL=superadmin@certchain.test SUPER_ADMIN_PASSWORD=LocalOnly123 SEED_DEV_PASSWORD=LocalOnly123
pnpm -C apps/api seed --dev && pnpm -C apps/api seed --dev
```
These passwords are throwaway values for the local stack only. Expected output, twice, with no errors:
```
super_admin ready
dev data ready: 5 learners, 3 educators, 2 institutions
```
Then check counts:
```bash
curl -s "$SUPABASE_URL/rest/v1/profiles?select=role" -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY"
```
Expected: 9 rows: 1 `super_admin`, 2 `institution_admin`, 1 `educator`, 5 `learner`.

- [ ] **Step 5: Commit**

```bash
git add apps/api/scripts/seed.ts apps/api/package.json apps/api/tsconfig.json .env.example pnpm-lock.yaml
git commit -m "feat(db): idempotent seed for super_admin and dev sample data" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Web foundation — test runner, tokens, Supabase client, message catalogue, UI primitives

**Files:**
- Modify: `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/index.css`
- Create:
  - `apps/web/src/vite-env.d.ts`, `src/test/setup.ts`
  - `src/lib/supabase.ts`, `src/lib/messages.ts`, `src/lib/messages.test.ts`
  - `src/components/ui/Button.tsx`, `src/components/ui/TextField.tsx`, `src/components/ui/FormError.tsx`, `src/components/ui/ui.test.tsx`
  - `src/components/FullPageLoading.tsx`

**Interfaces:**
- Consumes: `Database` from `src/types/database.ts`.
- Produces:
  - `supabase` client (imported **only** by `features/auth/authService.ts`).
  - `type Msg = { title: string; detail: string; action?: string }`, `msgOf(code?: string | null): Msg`, `MESSAGES`.
  - `<Button variant? loading?>`, `<TextField label hint? errorCode?>`, `<FormError code>`, `<FullPageLoading />`.
  - Tailwind utilities `bg-paper`, `bg-surface`, `bg-surface-sunk`, `text-ink`, `text-ink-soft`, `text-muted`, `border-rule`, `outline-focus`, `font-display`, `font-mono`, `shadow-card`.

- [ ] **Step 1: Install test deps and wire the runner**

Run:
```bash
pnpm -C apps/web add -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom
```
In `apps/web/package.json` `scripts`, add `"test": "vitest run"`.

Replace `apps/web/vite.config.ts`:
```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '../..',
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
})
```

Create `apps/web/src/test/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// The real client throws without env vars; tests mock authService instead.
vi.mock('../lib/supabase', () => ({ supabase: {} }))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
```

Create `apps/web/src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_API_URL?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
```

- [ ] **Step 2: Write failing tests for messages and primitives**

Create `apps/web/src/lib/messages.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { MESSAGES, msgOf } from './messages'

describe('msgOf', () => {
  it('returns the catalogue entry for a known code', () => {
    expect(msgOf('otp_invalid').title).toBe('รหัสยืนยันไม่ถูกต้อง')
  })
  it('falls back to a generic message that shows the code', () => {
    const m = msgOf('weird_code')
    expect(m.title).toBe('เกิดข้อผิดพลาด')
    expect(m.detail).toContain('weird_code')
  })
  it('handles missing code', () => {
    expect(msgOf(undefined).detail).toContain('unknown')
  })
  it('never uses banned words (GLOSSARY.md)', () => {
    const banned = ['เกียรติบัตร', 'OTP', 'hash', 'token', 'JWT', '2FA']
    for (const m of Object.values(MESSAGES)) {
      const text = `${m.title} ${m.detail} ${m.action ?? ''}`
      for (const word of banned) expect(text).not.toContain(word)
    }
  })
})
```

Create `apps/web/src/components/ui/ui.test.tsx`:
```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'
import { FormError } from './FormError'
import { TextField } from './TextField'

describe('ui primitives', () => {
  it('Button shows busy state and is disabled while loading', () => {
    render(<Button loading>บันทึก</Button>)
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
  it('FormError renders nothing without a code', () => {
    const { container } = render(<FormError code={null} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('FormError renders the catalogue message as an alert', () => {
    render(<FormError code="invalid_credentials" />)
    expect(screen.getByRole('alert')).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  })
  it('TextField links label and error to the input', () => {
    render(<TextField label="อีเมล" errorCode="invalid_email" />)
    const input = screen.getByLabelText('อีเมล')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('รูปแบบอีเมลไม่ถูกต้อง')
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (cannot resolve `./messages`, `./Button`, ...).

- [ ] **Step 3: Implement the message catalogue**

Create `apps/web/src/lib/messages.ts`:
```ts
// Error code → plain Thai (PROJECT_PLAN §8.1, §15.14). Every code an API route or authService returns must be listed here.
// Each message answers: what happened / why / what to do next. Words follow GLOSSARY.md.
export type Msg = { title: string; detail: string; action?: string }

export const MESSAGES: Record<string, Msg> = {
  // auth
  invalid_credentials: { title: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', detail: 'ระบบไม่พบบัญชีที่ตรงกับอีเมลและรหัสผ่านนี้', action: 'ตรวจสอบตัวพิมพ์และภาษาของแป้นพิมพ์ แล้วลองอีกครั้ง' },
  email_not_confirmed: { title: 'ยังไม่ได้ยืนยันอีเมล', detail: 'บัญชีนี้ต้องยืนยันอีเมลก่อนเข้าสู่ระบบ', action: 'กรอกรหัสยืนยัน 6 หลักที่ระบบส่งไปที่อีเมลของคุณ' },
  email_already_registered: { title: 'อีเมลนี้มีบัญชีอยู่แล้ว', detail: 'อีเมลนี้เคยใช้สมัครใช้งานแล้ว', action: 'เข้าสู่ระบบด้วยอีเมลนี้แทน' },
  weak_password: { title: 'รหัสผ่านยังไม่ปลอดภัยพอ', detail: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร และมีทั้งตัวอักษรภาษาอังกฤษและตัวเลข', action: 'ตั้งรหัสผ่านใหม่ให้ครบตามเงื่อนไข' },
  invalid_email: { title: 'รูปแบบอีเมลไม่ถูกต้อง', detail: 'อีเมลต้องอยู่ในรูปแบบ ชื่อ@โดเมน', action: 'ตรวจสอบอีเมลอีกครั้ง' },
  consent_required: { title: 'ยังไม่ได้ยอมรับเงื่อนไข', detail: 'การสมัครใช้งานต้องยอมรับเงื่อนไขการใช้งานและนโยบายความเป็นส่วนตัว', action: 'อ่านเงื่อนไข แล้วเลือกช่องยอมรับ' },
  register_role_required: { title: 'ยังไม่ได้เลือกบทบาท', detail: 'ระบบต้องรู้ว่าคุณเป็นนักเรียน/นักศึกษา หรือครู/อาจารย์', action: 'เลือกบทบาทที่ตรงกับคุณ' },
  name_required: { title: 'ยังไม่ได้กรอกชื่อ', detail: 'ชื่อและนามสกุลจะแสดงบนใบรับรองที่คุณได้รับ', action: 'กรอกชื่อและนามสกุลให้ครบ' },
  education_level_required: { title: 'ยังไม่ได้เลือกระดับการศึกษา', detail: 'ระดับการศึกษาช่วยให้สถาบันค้นหาคุณได้ถูกต้อง', action: 'เลือกระดับการศึกษาของคุณ' },
  position_required: { title: 'ยังไม่ได้กรอกตำแหน่ง', detail: 'ตำแหน่งจะแสดงเมื่อคุณออกใบรับรองในนามสถาบัน', action: 'กรอกตำแหน่ง เช่น ครู หรือ อาจารย์' },
  otp_invalid: { title: 'รหัสยืนยันไม่ถูกต้อง', detail: 'รหัส 6 หลักที่กรอกไม่ตรงหรือหมดอายุแล้ว', action: 'ตรวจสอบอีเมลล่าสุด หรือกด "ส่งรหัสอีกครั้ง"' },
  otp_incomplete: { title: 'กรอกรหัสยังไม่ครบ', detail: 'รหัสยืนยันมี 6 หลัก', action: 'กรอกตัวเลขให้ครบทั้ง 6 ช่อง' },
  not_staff_account: { title: 'บัญชีนี้ไม่ใช่บัญชีเจ้าหน้าที่ระบบ', detail: 'หน้านี้สำหรับเจ้าหน้าที่ระบบเท่านั้น', action: 'เข้าสู่ระบบที่หน้าเข้าสู่ระบบทั่วไปแทน' },
  account_suspended: { title: 'บัญชีนี้ถูกระงับ', detail: 'เจ้าหน้าที่ระบบระงับการใช้งานบัญชีนี้ไว้ชั่วคราว', action: 'ติดต่อผู้ดูแลระบบเพื่อสอบถามเหตุผล' },
  profile_missing: { title: 'ไม่พบข้อมูลบัญชี', detail: 'ระบบสร้างข้อมูลบัญชีของคุณไม่สมบูรณ์', action: 'ติดต่อผู้ดูแลระบบและแจ้งอีเมลที่ใช้สมัคร' },
  rate_limited: { title: 'ทำรายการถี่เกินไป', detail: 'เพื่อความปลอดภัย ระบบพักการทำรายการชั่วคราว', action: 'รอประมาณ 15 นาทีแล้วลองอีกครั้ง' },
  // generic
  network_error: { title: 'เชื่อมต่อไม่สำเร็จ', detail: 'อินเทอร์เน็ตอาจขัดข้องชั่วคราว', action: 'ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง' },
}

export function msgOf(code?: string | null): Msg {
  return (
    MESSAGES[code ?? ''] ?? {
      title: 'เกิดข้อผิดพลาด',
      detail: `ลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ (รหัส: ${code ?? 'unknown'})`,
    }
  )
}
```

- [ ] **Step 4: Implement primitives and the Supabase client**

Create `apps/web/src/components/ui/Button.tsx`:
```tsx
import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary'; loading?: boolean }

export function Button({ variant = 'primary', loading = false, disabled, className = '', children, ...rest }: Props) {
  const look = variant === 'primary' ? 'bg-ink text-surface' : 'border border-rule bg-surface text-ink'
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-base font-medium disabled:opacity-60 ${look} ${className}`}
    >
      {loading ? 'กำลังดำเนินการ…' : children}
    </button>
  )
}
```

Create `apps/web/src/components/ui/FormError.tsx`:
```tsx
import { msgOf } from '../../lib/messages'

export function FormError({ code }: { code: string | null | undefined }) {
  if (!code) return null
  const m = msgOf(code)
  return (
    <div role="alert" className="rounded-md border-l-4 border-ink bg-surface-sunk p-3">
      <p className="font-semibold">{m.title}</p>
      <p>{m.detail}</p>
      {m.action && <p className="text-ink-soft">{m.action}</p>}
    </div>
  )
}
```

Create `apps/web/src/components/ui/TextField.tsx`:
```tsx
import { useId, type InputHTMLAttributes } from 'react'
import { msgOf } from '../../lib/messages'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; errorCode?: string | null }

export function TextField({ label, hint, errorCode, id, className = '', ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const error = errorCode ? msgOf(errorCode) : null
  const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="font-medium">{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-11 rounded-md border border-rule bg-surface px-3 text-base ${className}`}
        {...rest}
      />
      {hint && !error && <p id={`${inputId}-hint`} className="text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${inputId}-err`} className="text-sm font-semibold">{error.title}</p>}
    </div>
  )
}
```

Create `apps/web/src/components/FullPageLoading.tsx`:
```tsx
export function FullPageLoading() {
  return <div role="status" className="p-8 text-ink-soft">กำลังโหลด…</div>
}
```

Create `apps/web/src/lib/supabase.ts`:
```ts
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !anonKey) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set (root .env)')

// Only features/auth/authService.ts (and later services/*) may import this.
export const supabase = createClient<Database>(url, anonKey)
```

- [ ] **Step 5: Tokens, fonts, Thai typography**

Replace `apps/web/src/index.css`:
```css
@import "tailwindcss";

/* DESIGN_SYSTEM.md §2 — the only place colour values live */
:root {
  --paper: #EFF2F5;
  --surface: #FFFFFF;
  --surface-sunk: #E4E9EE;
  --ink: #16283F;
  --ink-soft: #4A5C72;
  --muted: #8496A9;
  --rule: #CBD5DF;
  --seal: #0E7C66;
  --void: #8C1D2E;
  --amber: #A66A15;
  --focus: #1F6FEB;
  --r-sm: 4px;
  --r-md: 8px;
  --r-lg: 12px;
}

@theme inline {
  --color-paper: var(--paper);
  --color-surface: var(--surface);
  --color-surface-sunk: var(--surface-sunk);
  --color-ink: var(--ink);
  --color-ink-soft: var(--ink-soft);
  --color-muted: var(--muted);
  --color-rule: var(--rule);
  --color-seal: var(--seal);
  --color-void: var(--void);
  --color-amber: var(--amber);
  --color-focus: var(--focus);
  --radius-sm: var(--r-sm);
  --radius-md: var(--r-md);
  --radius-lg: var(--r-lg);
  --font-display: "Anuphan", "IBM Plex Sans Thai", system-ui, sans-serif;
  --font-sans: "IBM Plex Sans Thai", system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;
}

@theme {
  --shadow-card: 0 1px 2px rgba(22, 40, 63, .06), 0 4px 12px rgba(22, 40, 63, .04);
}

html {
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.65;
  word-break: normal;
  overflow-wrap: break-word;
  line-break: normal;
}
h1, h2, h3 { line-height: 1.35; }
:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
```

In `apps/web/index.html`:
- Change `<html lang="en">` to `<html lang="th">`.
- Change `<title>web</title>` to `<title>CertChain</title>`.
- Add inside `<head>`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@600;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Thai:wght@400;500;600&display=swap" rel="stylesheet" />
```

- [ ] **Step 6: Run tests, lint, typecheck, build**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck && pnpm -C apps/web build
```
Expected: 8 tests pass, and lint, typecheck, and build all exit 0.

- [ ] **Step 7: Commit**

```bash
git add apps/web pnpm-lock.yaml
git commit -m "feat(web): design tokens, test runner, supabase client, message catalogue, UI primitives" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Auth rules, auth service, AuthProvider, route guards

**Files:**
- Create:
  - `apps/web/src/features/auth/session.ts`, `session.test.ts`
  - `apps/web/src/features/auth/authService.ts`, `authService.test.ts`
  - `apps/web/src/features/auth/useAuth.tsx`
  - `apps/web/src/features/auth/guards.tsx`, `guards.test.tsx`

**Interfaces:**
- Consumes: `supabase` (Task 5), `Database` (Task 2), `FullPageLoading` (Task 5).
- Produces (later tasks use these exact names):
  - `session.ts`:
    - Types: `Profile`, `UserRole`, `MemberRole`, `Membership = { institution_id: string; member_role: MemberRole; institution_name: string }`, `Result<T = undefined> = { ok: true; data: T } | { ok: false; code: string }`.
    - Functions: `sessionAmr(session: Session | null): string[]`, `isOtpSession(session: Session | null): boolean`, `needsOtp(profile: Profile, memberships: Membership[]): boolean`, `isStaff(role: UserRole): boolean`, `homePath(profile: Profile): string`.
  - `authService.ts`:
    - `toCode(error: unknown): string`
    - `getSession(): Promise<Session | null>`
    - `onSessionChange(cb: (s: Session | null) => void): () => void`
    - `fetchAuthBundle(userId: string): Promise<{ profile: Profile | null; memberships: Membership[] }>`
    - `signInWithPassword(email, password): Promise<Result<{ userId: string }>>`
    - `sendLoginOtp(email): Promise<Result>`
    - `verifyLoginOtp(email, token): Promise<Result<{ userId: string }>>`
    - `signUp(input: SignUpInput): Promise<Result>`
    - `verifySignupOtp(email, token): Promise<Result<{ userId: string }>>`
    - `resendSignupOtp(email): Promise<Result>`
    - `signOut(): Promise<void>`
  - `useAuth.tsx`: `type AuthState`, `AuthContext`, `AuthProvider`, `useAuth()`.
  - `guards.tsx`: `RequireRole({ roles, children })`, `RequireMemberRole({ roles, children })`, `RequireSession({ children })`.

**Why `amr` instead of a sessionStorage flag (§15.8):**
- sessionStorage does not survive a new tab. WORKFLOW Phase 1 requires that the session survive a new tab.
- The JWT `amr` claim records how the session was created (`password` vs `otp`), persists with the session, and the API can check the same claim in Phase 3.

- [ ] **Step 1: Write failing tests for the pure rules**

Create `apps/web/src/features/auth/session.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { homePath, isOtpSession, isStaff, needsOtp, sessionAmr, type Membership, type Profile } from './session'

function fakeSession(amr: { method: string }[]): Session {
  const payload = btoa(JSON.stringify({ sub: 'u1', amr })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return { access_token: `x.${payload}.y` } as Session
}

const profile = (over: Partial<Profile> = {}): Profile => ({ role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile
const member = (member_role: Membership['member_role']): Membership => ({ institution_id: 'i1', member_role, institution_name: 'สถาบัน' })

describe('session rules', () => {
  it('reads amr methods from the access token', () => {
    expect(sessionAmr(fakeSession([{ method: 'password' }]))).toEqual(['password'])
  })
  it('returns [] for a malformed token or no session', () => {
    expect(sessionAmr({ access_token: 'garbage' } as Session)).toEqual([])
    expect(sessionAmr(null)).toEqual([])
  })
  it('treats otp sessions as verified, password sessions as not', () => {
    expect(isOtpSession(fakeSession([{ method: 'otp' }]))).toBe(true)
    expect(isOtpSession(fakeSession([{ method: 'password' }]))).toBe(false)
  })
  it('requires the second step for admin roles, issuers, and opted-in users', () => {
    expect(needsOtp(profile(), [])).toBe(false)
    expect(needsOtp(profile(), [member('member')])).toBe(false)
    expect(needsOtp(profile({ two_factor_enabled: true }), [])).toBe(true)
    expect(needsOtp(profile({ role: 'educator' }), [member('issuer')])).toBe(true)
    expect(needsOtp(profile({ role: 'institution_admin' }), [])).toBe(true)
    expect(needsOtp(profile({ role: 'platform_admin' }), [])).toBe(true)
  })
  it('routes staff to /admin and everyone else to /me', () => {
    expect(isStaff('super_admin')).toBe(true)
    expect(isStaff('institution_admin')).toBe(false)
    expect(homePath(profile({ role: 'platform_admin' }))).toBe('/admin/dashboard')
    expect(homePath(profile({ role: 'educator' }))).toBe('/me/dashboard')
  })
})
```

Create `apps/web/src/features/auth/authService.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { AuthError } from '@supabase/supabase-js'
import { toCode } from './authService'

const authError = (code: string) => Object.assign(new AuthError('x', 400), { code })

describe('toCode', () => {
  it('maps Supabase auth error codes to catalogue codes', () => {
    expect(toCode(authError('invalid_credentials'))).toBe('invalid_credentials')
    expect(toCode(authError('otp_expired'))).toBe('otp_invalid')
    expect(toCode(authError('over_email_send_rate_limit'))).toBe('rate_limited')
    expect(toCode(authError('user_already_exists'))).toBe('email_already_registered')
    expect(toCode(authError('weak_password'))).toBe('weak_password')
  })
  it('maps fetch failures to network_error', () => {
    expect(toCode(new TypeError('Failed to fetch'))).toBe('network_error')
  })
  it('passes unknown codes through so the fallback message can show them', () => {
    expect(toCode(authError('something_new'))).toBe('something_new')
    expect(toCode('nope')).toBe('unknown')
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (modules not found).

- [ ] **Step 2: Implement `session.ts`**

```ts
import type { Session } from '@supabase/supabase-js'
import type { Database } from '../../types/database'

export type Profile = Database['public']['Tables']['profiles']['Row']
export type UserRole = Database['public']['Enums']['user_role']
export type MemberRole = Database['public']['Enums']['member_role']
export type Membership = { institution_id: string; member_role: MemberRole; institution_name: string }
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; code: string }

/** Authentication methods recorded in the access token (`amr` claim). UX only — the API re-checks server-side. */
export function sessionAmr(session: Session | null): string[] {
  if (!session) return []
  try {
    const part = session.access_token.split('.')[1] ?? ''
    const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: { method?: string }[] }
    return (claims.amr ?? []).flatMap((a) => (a.method ? [a.method] : []))
  } catch {
    return []
  }
}

// Methods that prove the user read a code from their inbox. Verified against local Supabase in Task 10 Step 6.
const OTP_METHODS = new Set(['otp', 'email/signup', 'magiclink'])

export function isOtpSession(session: Session | null): boolean {
  return sessionAmr(session).some((m) => OTP_METHODS.has(m))
}

const STRICT_ROLES: UserRole[] = ['institution_admin', 'platform_admin', 'super_admin']

/** §10.1: the second step is mandatory for admins and anyone who can issue; optional for others. */
export function needsOtp(profile: Profile, memberships: Membership[]): boolean {
  return profile.two_factor_enabled || STRICT_ROLES.includes(profile.role) || memberships.some((m) => m.member_role !== 'member')
}

export function isStaff(role: UserRole): boolean {
  return role === 'platform_admin' || role === 'super_admin'
}

export function homePath(profile: Profile): string {
  return isStaff(profile.role) ? '/admin/dashboard' : '/me/dashboard'
}
```

- [ ] **Step 3: Implement `authService.ts`**

```ts
import { isAuthError, isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Membership, Profile, Result } from './session'

const CODE_MAP: Record<string, string> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  otp_expired: 'otp_invalid',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  user_already_exists: 'email_already_registered',
  email_exists: 'email_already_registered',
  weak_password: 'weak_password',
  validation_failed: 'invalid_email',
}

export function toCode(error: unknown): string {
  if (isAuthRetryableFetchError(error) || error instanceof TypeError) return 'network_error'
  if (isAuthError(error) && error.code) return CODE_MAP[error.code] ?? error.code
  return 'unknown'
}

const fail = (error: unknown): { ok: false; code: string } => ({ ok: false, code: toCode(error) })

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onSessionChange(cb: (session: Session | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session))
  return () => data.subscription.unsubscribe()
}

export async function fetchAuthBundle(userId: string): Promise<{ profile: Profile | null; memberships: Membership[] }> {
  const [profile, members] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('institution_members').select('institution_id, member_role, institutions(name)').eq('user_id', userId).eq('status', 'active'),
  ])
  if (profile.error) throw profile.error
  if (members.error) throw members.error
  return {
    profile: profile.data,
    memberships: members.data.map((m) => ({
      institution_id: m.institution_id,
      member_role: m.member_role,
      institution_name: m.institutions?.name ?? '',
    })),
  }
}

export async function signInWithPassword(email: string, password: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export async function sendLoginOtp(email: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  return error ? fail(error) : { ok: true, data: undefined }
}

export async function verifyLoginOtp(email: string, token: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export type SignUpMeta = {
  role: 'learner' | 'educator'
  first_name: string
  last_name: string
  education_level?: 'secondary' | 'higher' | 'other'
  university?: string
  position?: string
  consent_version: string
}
export type SignUpInput = { email: string; password: string; meta: SignUpMeta }

export async function signUp({ email, password, meta }: SignUpInput): Promise<Result> {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: meta } })
  if (error) return fail(error)
  // With email confirmation on, Supabase hides existing accounts by returning a user with no identities.
  if (data.user && data.user.identities?.length === 0) return { ok: false, code: 'email_already_registered' }
  return { ok: true, data: undefined }
}

export async function verifySignupOtp(email: string, token: string): Promise<Result<{ userId: string }>> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' })
  if (error || !data.user) return fail(error)
  return { ok: true, data: { userId: data.user.id } }
}

export async function resendSignupOtp(email: string): Promise<Result> {
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  return error ? fail(error) : { ok: true, data: undefined }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
```

Run: `pnpm -C apps/web test`. Expected: the session and authService tests pass.

- [ ] **Step 4: Write failing guard tests**

Create `apps/web/src/features/auth/guards.test.tsx`:
```tsx
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from './useAuth'
import { RequireMemberRole, RequireRole, RequireSession } from './guards'
import type { Profile } from './session'

vi.mock('./authService', () => ({}))

const otpSession = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'otp' }] }))}.y`, user: { id: 'u1' } } as Session
const pwSession = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'password' }] }))}.y`, user: { id: 'u1' } } as Session
const profile = (over: Partial<Profile> = {}) => ({ id: 'u1', role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile

function state(over: Partial<AuthState> = {}): AuthState {
  return { session: otpSession, profile: profile(), memberships: [], otpVerified: true, loading: false, ...over }
}

function renderAt(path: string, auth: AuthState, element: ReactNode, routePath = path) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={element} />
          <Route path="/login" element={<p>LOGIN</p>} />
          <Route path="/login/otp" element={<p>OTP</p>} />
          <Route path="/403" element={<p>FORBIDDEN</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const page = <p>SECRET</p>

describe('RequireRole', () => {
  it('shows loading while auth resolves', () => {
    renderAt('/x', state({ loading: true }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
  it('sends anonymous users to /login', () => {
    renderAt('/x', state({ session: null, profile: null }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
  it('sends suspended users to /login', () => {
    renderAt('/x', state({ profile: profile({ is_active: false }) }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
  it('asks for the code when the role requires it and the session is password-only', () => {
    renderAt('/x', state({ session: pwSession, otpVerified: false, profile: profile({ role: 'super_admin' }) }), <RequireRole roles={['super_admin']}>{page}</RequireRole>)
    expect(screen.getByText('OTP')).toBeInTheDocument()
  })
  it('lets a learner without the second step in', () => {
    renderAt('/x', state({ session: pwSession, otpVerified: false }), <RequireRole roles={['learner']}>{page}</RequireRole>)
    expect(screen.getByText('SECRET')).toBeInTheDocument()
  })
  it('forbids the wrong role', () => {
    renderAt('/x', state(), <RequireRole roles={['platform_admin']}>{page}</RequireRole>)
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
})

describe('RequireMemberRole', () => {
  const memberships = [{ institution_id: 'i1', member_role: 'issuer' as const, institution_name: 'สถาบัน' }]
  it('allows a matching membership', () => {
    renderAt('/institution/i1', state({ memberships }), <RequireMemberRole roles={['issuer']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('SECRET')).toBeInTheDocument()
  })
  it('forbids another institution', () => {
    renderAt('/institution/i2', state({ memberships }), <RequireMemberRole roles={['issuer']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
  it('forbids a lower member role', () => {
    renderAt('/institution/i1', state({ memberships }), <RequireMemberRole roles={['owner', 'admin']}>{page}</RequireMemberRole>, '/institution/:instId')
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument()
  })
})

describe('RequireSession', () => {
  it('needs a session', () => {
    renderAt('/x', state({ session: null }), <RequireSession>{page}</RequireSession>)
    expect(screen.getByText('LOGIN')).toBeInTheDocument()
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (`./useAuth`, `./guards` missing).

- [ ] **Step 5: Implement `useAuth.tsx` and `guards.tsx`**

`apps/web/src/features/auth/useAuth.tsx`:
```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { fetchAuthBundle, getSession, onSessionChange } from './authService'
import { isOtpSession, type Membership, type Profile } from './session'

export type AuthState = {
  session: Session | null
  profile: Profile | null
  memberships: Membership[]
  otpVerified: boolean
  loading: boolean
}

export const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void getSession().then((s) => {
      if (alive) {
        setSession(s)
        setReady(true)
      }
    })
    const stop = onSessionChange(setSession)
    return () => {
      alive = false
      stop()
    }
  }, [])

  const userId = session?.user.id
  const bundle = useQuery({
    queryKey: ['auth-bundle', userId],
    queryFn: () => fetchAuthBundle(userId as string),
    enabled: Boolean(userId),
  })

  const value: AuthState = {
    session,
    profile: bundle.data?.profile ?? null,
    memberships: bundle.data?.memberships ?? [],
    otpVerified: isOtpSession(session),
    loading: !ready || (Boolean(userId) && bundle.isPending),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
```

`apps/web/src/features/auth/guards.tsx`:
```tsx
import type { ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { FullPageLoading } from '../../components/FullPageLoading'
import { useAuth } from './useAuth'
import { needsOtp, type MemberRole, type UserRole } from './session'

export function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { session, profile, memberships, otpVerified, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoading />
  if (!session || !profile || !profile.is_active) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (needsOtp(profile, memberships) && !otpVerified) return <Navigate to="/login/otp" replace state={{ from: location.pathname }} />
  if (!roles.includes(profile.role)) return <Navigate to="/403" replace />
  return <>{children}</>
}

export function RequireMemberRole({ roles, children }: { roles: MemberRole[]; children: ReactNode }) {
  const { instId } = useParams()
  const { memberships } = useAuth()
  const membership = memberships.find((m) => m.institution_id === instId)
  if (!membership || !roles.includes(membership.member_role)) return <Navigate to="/403" replace />
  return <>{children}</>
}

export function RequireSession({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <FullPageLoading />
  if (!session) return <Navigate to="/login" replace />
  return <>{children}</>
}
```

- [ ] **Step 6: Run tests, lint, typecheck**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck
```
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/features/auth
git commit -m "feat(auth): auth service, session rules from JWT amr, AuthProvider and route guards" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Route table, zone layouts, placeholder pages

**Files:**
- Create:
  - `apps/web/src/app/nav.ts`, `src/app/ZoneLayout.tsx`, `src/app/router.tsx`, `src/app/router.test.tsx`
  - `src/components/PlaceholderPage.tsx`, `src/components/StatusPage.tsx`
  - `src/features/public/HomePage.tsx`, `src/lib/labels.ts`
- Modify: `apps/web/src/main.tsx`, `GLOSSARY.md` (§7)
- Delete: `apps/web/src/App.tsx`

**Interfaces:**
- Consumes: guards, `useAuth`, `AuthProvider`, `signOut` (Task 6); `Button` (Task 5).
- Produces:
  - `NavItem = { path: string; label: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[] }`.
  - `ME_NAV`, `INSTITUTION_NAV`, `ADMIN_NAV`, `visibleNav(nav, role, memberRole?)`.
  - `routes: RouteObject[]`, exported from `app/router.tsx`. Tasks 9–10 add entries to this array.
  - `USER_ROLE_LABEL`, `MEMBER_ROLE_LABEL`.
  - `<PlaceholderPage title backTo?>`, `<StatusPage code="403" | "404">`.

- [ ] **Step 1: Add new terms to `GLOSSARY.md` §7**

Replace the empty row `| | | | |` with:
```markdown
| หน้าสรุปหลักของแต่ละโซน (dashboard) | ภาพรวม | `dashboard` | 2026-10-06 |
| แบบใบรับรองที่สถาบันตั้งค่าไว้ (template) | แม่แบบใบรับรอง | `certificate_template` | 2026-10-06 |
| งานออกใบรับรองทีละหลายใบจากไฟล์ CSV (batch job) | งานออกใบรับรองหลายใบ | `issue_job` | 2026-10-06 |
| บันทึกการกระทำในระบบ (audit log) | ประวัติการทำรายการ | `audit_log` | 2026-10-06 |
```

- [ ] **Step 2: Write the failing router test**

Create `apps/web/src/app/router.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../features/auth/useAuth'
import type { Membership, Profile } from '../features/auth/session'
import { routes } from './router'
import { ADMIN_NAV, INSTITUTION_NAV, visibleNav } from './nav'

vi.mock('../features/auth/authService', () => ({ signOut: vi.fn() }))

const session = { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'otp' }] }))}.y`, user: { id: 'u1' } } as Session

function renderAt(path: string, role: Profile['role'], memberships: Membership[] = []) {
  const auth: AuthState = {
    session,
    profile: { id: 'u1', role, first_name: 'ทดสอบ', last_name: 'ระบบ', two_factor_enabled: false, is_active: true } as Profile,
    memberships,
    otpVerified: true,
    loading: false,
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>)
}

const issuerOf = (id: string): Membership => ({ institution_id: id, member_role: 'issuer', institution_name: 'มหาวิทยาลัยตัวอย่าง' })

describe('navigation rules', () => {
  it('hides admin-only institution menus from issuers', () => {
    const labels = visibleNav(INSTITUTION_NAV, 'educator', 'issuer').map((n) => n.path)
    expect(labels).toContain('issue')
    expect(labels).not.toContain('members')
  })
  it('shows only the overview to plain members', () => {
    expect(visibleNav(INSTITUTION_NAV, 'learner', 'member').map((n) => n.path)).toEqual(['dashboard'])
  })
  it('hides super-admin menus from platform admins', () => {
    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).not.toContain('system')
    expect(visibleNav(ADMIN_NAV, 'super_admin').map((n) => n.path)).toContain('system')
  })
})

describe('routes', () => {
  it('learner reaches their zone', async () => {
    renderAt('/me/dashboard', 'learner')
    expect(await screen.findByRole('heading', { level: 1, name: 'ภาพรวม' })).toBeInTheDocument()
  })
  it('learner is forbidden from /admin', async () => {
    renderAt('/admin/dashboard', 'learner')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('platform admin is forbidden from /admin/system', async () => {
    renderAt('/admin/system', 'platform_admin')
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('issuer can open issue page but not members', async () => {
    renderAt('/institution/i1/issue', 'educator', [issuerOf('i1')])
    expect(await screen.findByRole('heading', { level: 1, name: 'ออกใบรับรอง' })).toBeInTheDocument()
  })
  it('issuer is forbidden from members page', async () => {
    renderAt('/institution/i1/members', 'educator', [issuerOf('i1')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('unknown path shows 404', async () => {
    renderAt('/nope', 'learner')
    expect(await screen.findByText('ไม่พบหน้าที่ต้องการ')).toBeInTheDocument()
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (`./router`, `./nav` missing).

- [ ] **Step 3: Implement nav, labels, pages**

`apps/web/src/app/nav.ts`:
```ts
import type { MemberRole, UserRole } from '../features/auth/session'

export type NavItem = { path: string; label: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[] }

const INST_ADMINS: MemberRole[] = ['owner', 'admin']
const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']

export const ME_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'documents', label: 'แฟ้มสะสมผลงาน' },
  { path: 'upload', label: 'อัปโหลดผลงาน' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว' },
  { path: 'institutions', label: 'สถาบันของฉัน' },
  { path: 'settings', label: 'ตั้งค่า' },
]

export const INSTITUTION_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'issue', label: 'ออกใบรับรอง', memberRoles: ISSUERS },
  { path: 'issued', label: 'ใบรับรองที่ออกแล้ว', memberRoles: ISSUERS },
  { path: 'jobs', label: 'งานออกใบรับรองหลายใบ', memberRoles: ISSUERS },
  { path: 'revoke', label: 'เพิกถอนใบรับรอง', memberRoles: ISSUERS },
  { path: 'templates', label: 'แม่แบบใบรับรอง', memberRoles: INST_ADMINS },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS },
  { path: 'audit', label: 'ประวัติการทำรายการ', memberRoles: INST_ADMINS },
]

export const ADMIN_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'requests', label: 'คำขออนุมัติสถาบัน' },
  { path: 'institutions', label: 'สถาบัน' },
  { path: 'users', label: 'ผู้ใช้' },
  { path: 'logs', label: 'ประวัติการทำรายการและรายงาน' },
  { path: 'admins', label: 'เจ้าหน้าที่ระบบ', platformRoles: ['super_admin'] },
  { path: 'system', label: 'ตั้งค่าระบบ', platformRoles: ['super_admin'] },
]

export function visibleNav(nav: NavItem[], role: UserRole, memberRole?: MemberRole): NavItem[] {
  return nav.filter(
    (n) =>
      (!n.platformRoles || n.platformRoles.includes(role)) &&
      (!n.memberRoles || (memberRole !== undefined && n.memberRoles.includes(memberRole))),
  )
}
```

`apps/web/src/lib/labels.ts`:
```ts
import type { MemberRole, UserRole } from '../features/auth/session'

// GLOSSARY.md §3
export const USER_ROLE_LABEL: Record<UserRole, string> = {
  learner: 'นักเรียน/นักศึกษา',
  educator: 'ครู/อาจารย์',
  institution_admin: 'ผู้ดูแลสถาบัน',
  platform_admin: 'เจ้าหน้าที่ระบบ',
  super_admin: 'ผู้ดูแลระบบสูงสุด',
}

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'เจ้าของบัญชีสถาบัน',
  admin: 'ผู้ดูแลสถาบัน',
  issuer: 'ผู้มีสิทธิ์ออกใบรับรอง',
  member: 'สมาชิก',
}
```

`apps/web/src/components/PlaceholderPage.tsx`:
```tsx
import { Link } from 'react-router-dom'

export function PlaceholderPage({ title, backTo = '../dashboard' }: { title: string; backTo?: string }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="text-ink-soft">ส่วนนี้กำลังพัฒนา และจะเปิดใช้งานในระยะถัดไป</p>
      <Link to={backTo} relative="path" className="underline">กลับไปหน้าภาพรวม</Link>
    </section>
  )
}
```

`apps/web/src/components/StatusPage.tsx`:
```tsx
import { Link } from 'react-router-dom'

const TEXT = {
  '403': { title: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้', detail: 'บัญชีของคุณไม่มีสิทธิ์ใช้งานส่วนนี้ หากคิดว่าเป็นข้อผิดพลาด ให้ติดต่อผู้ดูแลสถาบันหรือผู้ดูแลระบบ' },
  '404': { title: 'ไม่พบหน้าที่ต้องการ', detail: 'ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว' },
} as const

export function StatusPage({ code }: { code: keyof typeof TEXT }) {
  const t = TEXT[code]
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <h1 className="font-display text-3xl">{t.title}</h1>
      <p>{t.detail}</p>
      <Link to="/" className="underline">กลับไปหน้าแรก</Link>
    </main>
  )
}
```

`apps/web/src/features/public/HomePage.tsx`:
```tsx
import { Link } from 'react-router-dom'

const linkButton = 'inline-flex min-h-11 items-center rounded-md px-4 font-medium'

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 className="font-display text-5xl">CertChain</h1>
      <p className="text-lg">แฟ้มสะสมผลงานและใบรับรองที่ใครก็ตรวจสอบได้ บันทึกไว้บนบล็อกเชน</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/login" className={`${linkButton} bg-ink text-surface`}>เข้าสู่ระบบ</Link>
        <Link to="/register" className={`${linkButton} border border-rule bg-surface`}>สมัครใช้งาน</Link>
      </div>
    </main>
  )
}
```

- [ ] **Step 4: Implement `ZoneLayout.tsx`**

```tsx
import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { signOut } from '../features/auth/authService'
import { useAuth } from '../features/auth/useAuth'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../lib/labels'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, visibleNav } from './nav'

type Zone = 'me' | 'institution' | 'admin'
const NAV = { me: ME_NAV, institution: INSTITUTION_NAV, admin: ADMIN_NAV }

export function ZoneLayout({ zone }: { zone: Zone }) {
  const { profile, memberships } = useAuth()
  const { instId } = useParams()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  if (!profile) return null

  const membership = zone === 'institution' ? memberships.find((m) => m.institution_id === instId) : undefined
  const items = visibleNav(NAV[zone], profile.role, membership?.member_role)
  const title = zone === 'admin' ? 'ระบบเจ้าหน้าที่' : zone === 'institution' ? membership?.institution_name ?? '' : 'แฟ้มสะสมผลงานของฉัน'
  const roleLabel = membership ? MEMBER_ROLE_LABEL[membership.member_role] : USER_ROLE_LABEL[profile.role]

  const logout = async () => {
    setBusy(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen md:grid md:grid-cols-[260px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <aside className="flex flex-col gap-4 border-b border-rule bg-surface p-4 md:min-h-screen md:border-r md:border-b-0">
        <div>
          <p className="font-display text-xl">{title}</p>
          <p className="text-sm text-ink-soft">{profile.first_name} {profile.last_name} · {roleLabel}</p>
        </div>
        <nav aria-label="เมนูหลัก">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap rounded-md px-3 ${isActive ? 'bg-surface-sunk font-semibold' : ''}`}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {zone === 'me' && memberships.length > 0 && (
          <nav aria-label="สถาบันของฉัน">
            <p className="text-sm font-semibold text-ink-soft">สถาบันของฉัน</p>
            <ul className="flex flex-col gap-1">
              {memberships.map((m) => (
                <li key={m.institution_id}>
                  <Link to={`/institution/${m.institution_id}/dashboard`} className="flex min-h-11 items-center rounded-md px-3">{m.institution_name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {zone === 'institution' && <Link to="/me/dashboard" className="underline">กลับไปแฟ้มสะสมผลงานของฉัน</Link>}
        <Button variant="secondary" loading={busy} onClick={() => void logout()} className="mt-auto">ออกจากระบบ</Button>
      </aside>
      <main id="main" className="p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 5: Implement `router.tsx` and `main.tsx`**

`apps/web/src/app/router.tsx`:
```tsx
import type { ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { StatusPage } from '../components/StatusPage'
import { RequireMemberRole, RequireRole } from '../features/auth/guards'
import type { MemberRole, UserRole } from '../features/auth/session'
import { HomePage } from '../features/public/HomePage'
import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, type NavItem } from './nav'
import { ZoneLayout } from './ZoneLayout'

const ME_ROLES: UserRole[] = ['learner', 'educator', 'institution_admin']
const STAFF: UserRole[] = ['platform_admin', 'super_admin']
const ANY_MEMBER: MemberRole[] = ['owner', 'admin', 'issuer', 'member']

function zoneChildren(nav: NavItem[], wrap: (item: NavItem, page: ReactNode) => ReactNode): RouteObject[] {
  return [
    { index: true, element: <Navigate to="dashboard" replace /> },
    ...nav.map((item) => ({ path: item.path, element: wrap(item, <PlaceholderPage title={item.label} />) })),
  ]
}

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/privacy', element: <PlaceholderPage title="นโยบายความเป็นส่วนตัว" backTo="/" /> },
  { path: '/terms', element: <PlaceholderPage title="เงื่อนไขการใช้งาน" backTo="/" /> },
  {
    path: '/me',
    element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
    children: zoneChildren(ME_NAV, (_item, page) => page),
  },
  {
    path: '/institution/:instId',
    element: (
      <RequireRole roles={ME_ROLES}>
        <RequireMemberRole roles={ANY_MEMBER}><ZoneLayout zone="institution" /></RequireMemberRole>
      </RequireRole>
    ),
    children: zoneChildren(INSTITUTION_NAV, (item, page) =>
      item.memberRoles ? <RequireMemberRole roles={item.memberRoles}>{page}</RequireMemberRole> : page,
    ),
  },
  {
    path: '/admin',
    element: <RequireRole roles={STAFF}><ZoneLayout zone="admin" /></RequireRole>,
    children: zoneChildren(ADMIN_NAV, (item, page) =>
      item.platformRoles ? <RequireRole roles={item.platformRoles}>{page}</RequireRole> : page,
    ),
  },
  { path: '/403', element: <StatusPage code="403" /> },
  { path: '*', element: <StatusPage code="404" /> },
]
```

Replace `apps/web/src/main.tsx`:
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import { routes } from './app/router'
import { AuthProvider } from './features/auth/useAuth'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })
const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
```

Delete `apps/web/src/App.tsx`. Also delete `apps/web/src/App.css` and `apps/web/src/assets/` if present and no longer imported.

- [ ] **Step 6: Run tests, lint, typecheck, build**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck && pnpm -C apps/web build
```
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add -A apps/web GLOSSARY.md
git commit -m "feat(web): route table, guarded zone layouts with role menus, placeholder pages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Wizard, code input, code form

**Files:**
- Create:
  - `apps/web/src/components/wizard/Wizard.tsx`, `Wizard.test.tsx`
  - `apps/web/src/components/ui/OtpInput.tsx`
  - `apps/web/src/features/auth/OtpForm.tsx`, `OtpForm.test.tsx`
  - `apps/web/src/features/auth/AuthCard.tsx`

**Interfaces:**
- Consumes: `Button`, `FormError` (Task 5); `Result` (Task 6).
- Produces:
  - `WizardCtx<T> = { data: T; setData: (patch: Partial<T>) => void; next: () => Promise<void>; back: () => void; submitting: boolean }`.
  - `WizardStep<T> = { id; title; description; render(ctx); validate?(data): Promise<true | string> | true | string; nextLabel?; lockBack?; ownControls?; final? }`.
  - `<Wizard steps initial storageKey? draftOmit? />`.
  - `<OtpInput value onChange disabled? autoFocus? />`.
  - `<OtpForm<T> email submitLabel verify(token): Promise<Result<T>> resend(): Promise<Result> onVerified(data: T) initialCooldown? />`.
  - `<AuthCard title>{children}</AuthCard>`.

The wizard follows the §8.2 rules:
- Progress shows names and x/y (dots on mobile).
- Back never loses data. Completed steps are clickable unless a later step locks back.
- Validation runs before moving on.
- The draft is autosaved to sessionStorage after 500 ms, minus `draftOmit` keys. A restore prompt shows on mount.
- A `final` step clears the draft.

- [ ] **Step 1: Write failing tests**

`apps/web/src/components/wizard/Wizard.test.tsx`:
```tsx
import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Wizard, type WizardStep } from './Wizard'

type D = { name: string; secret: string }
const initial: D = { name: '', secret: '' }

const steps: WizardStep<D>[] = [
  {
    id: 'one', title: 'ขั้นแรก', description: 'กรอกชื่อ',
    render: (ctx) => (
      <>
        <label>ชื่อ<input value={ctx.data.name} onChange={(e) => ctx.setData({ name: e.target.value })} /></label>
        <label>ลับ<input value={ctx.data.secret} onChange={(e) => ctx.setData({ secret: e.target.value })} /></label>
      </>
    ),
    validate: (d) => (d.name ? true : 'name_required'),
  },
  { id: 'two', title: 'ขั้นสอง', description: 'ยืนยัน', render: () => <p>STEP TWO</p>, lockBack: true },
  { id: 'done', title: 'เสร็จสิ้น', description: 'จบ', render: () => <p>DONE</p>, final: true },
]

describe('Wizard', () => {
  it('blocks next until the step validates, then shows the catalogue message', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={steps} initial={initial} />)
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกชื่อ')
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('STEP TWO')).toBeInTheDocument()
  })

  it('shows progress as x/y', () => {
    render(<Wizard steps={steps} initial={initial} />)
    expect(screen.getByText('ขั้นที่ 1/3: ขั้นแรก')).toBeInTheDocument()
  })

  it('hides back on a lockBack step', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={steps} initial={initial} />)
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.queryByRole('button', { name: 'ย้อนกลับ' })).not.toBeInTheDocument()
  })

  it('autosaves without omitted keys and offers to restore', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Wizard steps={steps} initial={initial} storageKey="t" draftOmit={['secret']} />)
    await user.type(screen.getByLabelText('ชื่อ'), 'สมชาย')
    await user.type(screen.getByLabelText('ลับ'), 'pw123')
    await waitFor(() => expect(sessionStorage.getItem('t')).toContain('สมชาย'))
    expect(sessionStorage.getItem('t')).not.toContain('pw123')
    unmount()
    render(<Wizard steps={steps} initial={initial} storageKey="t" draftOmit={['secret']} />)
    await user.click(screen.getByRole('button', { name: 'ทำต่อจากเดิม' }))
    expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมชาย')
    expect(screen.getByLabelText('ลับ')).toHaveValue('')
  })

  it('clears the draft on reaching a final step', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={[steps[0]!, steps[2]!]} initial={initial} storageKey="t" />)
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await waitFor(() => expect(sessionStorage.getItem('t')).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('DONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('t')).toBeNull()
  })
})
```

`apps/web/src/features/auth/OtpForm.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OtpForm } from './OtpForm'

const ok = { ok: true as const, data: undefined }

describe('OtpForm', () => {
  it('fills six boxes from the keyboard and verifies', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue(ok)
    const onVerified = vi.fn()
    render(<OtpForm email="a@b.co" submitLabel="ยืนยันอีเมล" verify={verify} resend={vi.fn()} onVerified={onVerified} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'ยืนยันอีเมล' }))
    expect(verify).toHaveBeenCalledWith('123456')
    expect(onVerified).toHaveBeenCalled()
  })

  it('accepts a pasted code', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue(ok)
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.paste('654321')
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(verify).toHaveBeenCalledWith('654321')
  })

  it('rejects an incomplete code without calling verify', async () => {
    const user = userEvent.setup()
    const verify = vi.fn()
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(verify).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('กรอกรหัสยังไม่ครบ')
  })

  it('shows the error message when verify fails', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue({ ok: false, code: 'otp_invalid' })
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('111111')
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสยืนยันไม่ถูกต้อง')
  })

  it('keeps resend disabled during the cooldown', () => {
    vi.useFakeTimers()
    const resend = vi.fn().mockResolvedValue(ok)
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={vi.fn()} resend={resend} onVerified={vi.fn()} initialCooldown={2} />)
    expect(screen.getByRole('button', { name: /ส่งรหัสอีกครั้งได้ใน 2 วินาที/ })).toBeDisabled()
    // one act per tick: each tick schedules the next timeout only after React re-renders
    act(() => { vi.advanceTimersByTime(1000) })
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByRole('button', { name: 'ส่งรหัสอีกครั้ง' })).toBeEnabled()
    vi.useRealTimers()
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (modules missing).

- [ ] **Step 2: Implement `Wizard.tsx`**

```tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../ui/Button'
import { FormError } from '../ui/FormError'

export type WizardCtx<T> = {
  data: T
  setData: (patch: Partial<T>) => void
  next: () => Promise<void>
  back: () => void
  submitting: boolean
}

export type WizardStep<T> = {
  id: string
  title: string
  description: string
  render: (ctx: WizardCtx<T>) => ReactNode
  /** true = ok; string = message code from lib/messages.ts. May perform the step's side effect (e.g. sign up). */
  validate?: (data: T) => Promise<true | string> | true | string
  nextLabel?: string
  /** Earlier steps cannot be revisited once this step is reached (e.g. the account was already created). */
  lockBack?: boolean
  /** The step renders its own buttons (e.g. the code form). */
  ownControls?: boolean
  /** Result step: no buttons, clears the saved draft. */
  final?: boolean
}

type Draft<T> = { index: number; data: Partial<T> }

type Props<T> = { steps: WizardStep<T>[]; initial: T; storageKey?: string; draftOmit?: (keyof T)[] }

function readDraft<T>(key?: string): Draft<T> | null {
  if (!key) return null
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Draft<T>) : null
  } catch {
    return null
  }
}

function removeDraft(key?: string) {
  if (!key) return
  try {
    sessionStorage.removeItem(key)
  } catch {
    // storage unavailable (private mode) — nothing to clear
  }
}

export function Wizard<T extends object>({ steps, initial, storageKey, draftOmit = [] }: Props<T>) {
  const [data, setDataState] = useState<T>(initial)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pendingDraft, setPendingDraft] = useState<Draft<T> | null>(() => readDraft<T>(storageKey))
  const [saved, setSaved] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const step = steps[index]!
  const omitKey = draftOmit.join(',')

  useEffect(() => {
    headingRef.current?.focus()
  }, [index])

  useEffect(() => {
    if (step.final) {
      removeDraft(storageKey)
      return
    }
    if (!storageKey || pendingDraft) return
    const timer = setTimeout(() => {
      const copy: Partial<T> = { ...data }
      for (const key of omitKey.split(',').filter(Boolean)) delete copy[key as keyof T]
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ index, data: copy }))
        setSaved(true)
      } catch {
        // storage unavailable — the wizard still works without drafts
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [data, index, storageKey, pendingDraft, step.final, omitKey])

  const reachable = (i: number) => i >= 0 && i < index && steps.slice(i + 1, index + 1).every((s) => !s.lockBack && !s.final)

  const setData = (patch: Partial<T>) => {
    setDataState((d) => ({ ...d, ...patch }))
    setError(null)
  }

  const next = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const result = step.validate ? await step.validate(data) : true
      if (result !== true) {
        setError(result)
        return
      }
      setIndex((i) => Math.min(i + 1, steps.length - 1))
    } catch {
      setError('network_error')
    } finally {
      setSubmitting(false)
    }
  }

  const back = () => {
    if (reachable(index - 1)) {
      setIndex(index - 1)
      setError(null)
    }
  }

  if (pendingDraft) {
    return (
      <section className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">
        <h2 className="font-display text-xl">มีข้อมูลที่กรอกค้างไว้</h2>
        <p>ต้องการทำต่อจากเดิม หรือเริ่มกรอกใหม่</p>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setDataState({ ...initial, ...pendingDraft.data })
              setIndex(Math.min(pendingDraft.index, steps.length - 1))
              setPendingDraft(null)
            }}
          >
            ทำต่อจากเดิม
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              removeDraft(storageKey)
              setPendingDraft(null)
            }}
          >
            เริ่มใหม่
          </Button>
        </div>
      </section>
    )
  }

  const ctx: WizardCtx<T> = { data, setData, next, back, submitting }
  const showControls = !step.ownControls && !step.final
  const body = (
    <>
      <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl">{step.title}</h2>
      <p className="text-ink-soft">{step.description}</p>
      {step.render(ctx)}
      <FormError code={error} />
      {showControls && (
        <div className="sticky bottom-0 flex gap-3 bg-surface py-3 md:static">
          {reachable(index - 1) && <Button type="button" variant="secondary" onClick={back}>ย้อนกลับ</Button>}
          <Button type="submit" loading={submitting}>{step.nextLabel ?? 'ถัดไป'}</Button>
        </div>
      )}
    </>
  )

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="ขั้นตอน" className="flex flex-col gap-2">
        <p className="font-medium md:hidden">ขั้นที่ {index + 1}/{steps.length}: {step.title}</p>
        <div className="flex gap-1 md:hidden" aria-hidden="true">
          {steps.map((s, i) => <span key={s.id} className={`h-2 w-2 rounded-full ${i <= index ? 'bg-ink' : 'bg-rule'}`} />)}
        </div>
        <ol className="hidden flex-wrap gap-4 md:flex">
          {steps.map((s, i) => (
            <li key={s.id}>
              {reachable(i) ? (
                <button type="button" className="underline" onClick={() => setIndex(i)}>{i + 1}. {s.title}</button>
              ) : (
                <span aria-current={i === index ? 'step' : undefined} className={i === index ? 'font-semibold' : 'text-ink-soft'}>
                  {i + 1}. {s.title}
                </span>
              )}
            </li>
          ))}
        </ol>
        {storageKey && saved && !step.final && <p aria-live="polite" className="text-sm text-ink-soft">บันทึกร่างแล้ว</p>}
      </nav>
      {showControls ? (
        <form
          className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void next()
          }}
        >
          {body}
        </form>
      ) : (
        <div className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">{body}</div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Implement `OtpInput.tsx`, `OtpForm.tsx`, `AuthCard.tsx`**

`apps/web/src/components/ui/OtpInput.tsx`:
```tsx
import { useRef } from 'react'

type Props = { value: string; onChange: (value: string) => void; disabled?: boolean; autoFocus?: boolean }

/** Six boxes holding one contiguous code; focus always moves to the next empty box. */
export function OtpInput({ value, onChange, disabled, autoFocus }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(i, 5))]?.focus()

  return (
    <div role="group" aria-label="รหัสยืนยัน 6 หลัก" className="flex gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          aria-label={`รหัสหลักที่ ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          autoFocus={autoFocus && i === 0}
          disabled={disabled}
          value={value[i] ?? ''}
          className="h-12 w-11 rounded-md border border-rule bg-surface text-center font-mono text-xl"
          onFocus={() => {
            if (i > value.length) focusAt(value.length)
          }}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            if (digits.length >= 6) {
              onChange(digits.slice(0, 6))
              focusAt(5)
              return
            }
            const ch = digits.slice(-1)
            if (!ch) return
            const pos = Math.min(i, value.length)
            onChange((value.slice(0, pos) + ch + value.slice(pos + 1)).slice(0, 6))
            focusAt(pos + 1)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Backspace') return
            e.preventDefault()
            const pos = value[i] ? i : i - 1
            if (pos < 0) return
            onChange(value.slice(0, pos) + value.slice(pos + 1))
            focusAt(pos)
          }}
          onPaste={(e) => {
            const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (!digits) return
            e.preventDefault()
            onChange(digits)
            focusAt(digits.length)
          }}
        />
      ))}
    </div>
  )
}
```

`apps/web/src/features/auth/OtpForm.tsx`:
```tsx
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { OtpInput } from '../../components/ui/OtpInput'
import type { Result } from './session'

type Props<T> = {
  email: string
  submitLabel: string
  verify: (token: string) => Promise<Result<T>>
  resend: () => Promise<Result>
  onVerified: (data: T) => void
  initialCooldown?: number
}

export function OtpForm<T>({ email, submitLabel, verify, resend, onVerified, initialCooldown = 60 }: Props<T>) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(initialCooldown)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) {
      setError('otp_incomplete')
      return
    }
    setBusy(true)
    setError(null)
    const result = await verify(code)
    setBusy(false)
    if (result.ok) onVerified(result.data)
    else {
      setError(result.code)
      setCode('')
    }
  }

  const doResend = async () => {
    setError(null)
    const result = await resend()
    if (result.ok) setCooldown(60)
    else setError(result.code)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
      <p>ระบบส่งรหัสยืนยัน 6 หลักไปที่ <strong>{email}</strong> รหัสมีอายุ 10 นาที</p>
      <OtpInput value={code} onChange={(v) => { setCode(v); setError(null) }} disabled={busy} autoFocus />
      <FormError code={error} />
      <Button type="submit" loading={busy}>{submitLabel}</Button>
      <Button type="button" variant="secondary" disabled={cooldown > 0} onClick={() => void doResend()}>
        {cooldown > 0 ? `ส่งรหัสอีกครั้งได้ใน ${cooldown} วินาที` : 'ส่งรหัสอีกครั้ง'}
      </Button>
    </form>
  )
}
```

`apps/web/src/features/auth/AuthCard.tsx`:
```tsx
import type { ReactNode } from 'react'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 md:p-8">
      <p className="font-display text-xl">CertChain</p>
      <div className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">
        <h1 className="font-display text-2xl">{title}</h1>
        {children}
      </div>
    </main>
  )
}
```

- [ ] **Step 4: Run tests, lint, typecheck**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components apps/web/src/features/auth
git commit -m "feat(web): wizard with drafts and step locks, six-box code input and code form" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Register wizard (`/register`)

**Files:**
- Create:
  - `apps/web/src/features/auth/register/validation.ts`, `validation.test.ts`
  - `apps/web/src/features/auth/register/registerSteps.tsx`
  - `apps/web/src/features/auth/register/RegisterPage.tsx`, `RegisterPage.test.tsx`
  - `apps/web/src/lib/consent.ts`
- Modify: `apps/web/src/app/router.tsx`

**Interfaces:**
- Consumes: `Wizard`, `WizardStep` (Task 8); `OtpForm`, `AuthCard` (Task 8); `signUp`, `verifySignupOtp`, `resendSignupOtp`, `SignUpMeta` (Task 6); `TextField`, `FormError` (Task 5).
- Produces:
  - Type `RegisterData`.
  - Functions `validateRole`, `validatePersonal`, `validateAccount`, `passwordStrength(pw): 0 | 1 | 2 | 3`, `isPasswordAcceptable(pw)`, `toSignUpMeta(d: RegisterData): SignUpMeta`.
  - Constant `CONSENT_VERSION = 'v1'`.
  - Route `/register`.

The steps follow §8.2: ① role → ② personal info → ③ account + consent (this step's "next" creates the account) → ④ email code (`lockBack`, `ownControls`) → ⑤ welcome (`final`). The password is never written to the draft (`draftOmit: ['password']`).

- [ ] **Step 1: Write failing tests**

`apps/web/src/features/auth/register/validation.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { EMPTY_REGISTER, isPasswordAcceptable, passwordStrength, toSignUpMeta, validateAccount, validatePersonal, validateRole, type RegisterData } from './validation'

const d = (over: Partial<RegisterData>): RegisterData => ({ ...EMPTY_REGISTER, ...over })

describe('register validation', () => {
  it('needs a role', () => {
    expect(validateRole(d({}))).toBe('register_role_required')
    expect(validateRole(d({ role: 'learner' }))).toBe(true)
  })
  it('needs names, and level for learners or position for educators', () => {
    expect(validatePersonal(d({ role: 'learner' }))).toBe('name_required')
    expect(validatePersonal(d({ role: 'learner', first_name: 'ก', last_name: 'ข' }))).toBe('education_level_required')
    expect(validatePersonal(d({ role: 'educator', first_name: 'ก', last_name: 'ข' }))).toBe('position_required')
    expect(validatePersonal(d({ role: 'educator', first_name: 'ก', last_name: 'ข', position: 'ครู' }))).toBe(true)
  })
  it('checks email, password rule and consent in that order', () => {
    expect(validateAccount(d({ email: 'nope' }))).toBe('invalid_email')
    expect(validateAccount(d({ email: 'a@b.co', password: 'short1' }))).toBe('weak_password')
    expect(validateAccount(d({ email: 'a@b.co', password: 'longenough1' }))).toBe('consent_required')
    expect(validateAccount(d({ email: 'a@b.co', password: 'longenough1', consent: true }))).toBe(true)
  })
  it('scores passwords', () => {
    expect(isPasswordAcceptable('abcdefgh')).toBe(false)
    expect(passwordStrength('abcdefg1')).toBe(1)
    expect(passwordStrength('abcdefghijk1')).toBe(2)
    expect(passwordStrength('Abcdefghijk1!')).toBe(3)
  })
  it('builds signup metadata per role', () => {
    const learner = toSignUpMeta(d({ role: 'learner', first_name: ' ก ', last_name: 'ข', education_level: 'higher', university: '', position: 'x' }))
    expect(learner).toEqual({ role: 'learner', first_name: 'ก', last_name: 'ข', education_level: 'higher', university: undefined, position: undefined, consent_version: 'v1' })
    const educator = toSignUpMeta(d({ role: 'educator', first_name: 'ก', last_name: 'ข', position: 'ครู', education_level: 'higher' }))
    expect(educator.education_level).toBeUndefined()
    expect(educator.position).toBe('ครู')
  })
})
```

`apps/web/src/features/auth/register/RegisterPage.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { RegisterPage } from './RegisterPage'
import { signUp, verifySignupOtp } from '../authService'

vi.mock('../authService', () => ({
  signUp: vi.fn(),
  verifySignupOtp: vi.fn(),
  resendSignupOtp: vi.fn(),
}))

async function fillUntilAccount(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText(/นักเรียน\/นักศึกษา/))
  await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
  await user.type(screen.getByLabelText('ชื่อ'), 'ธนกร')
  await user.type(screen.getByLabelText('นามสกุล'), 'ศรีวัฒน์')
  await user.selectOptions(screen.getByLabelText('ระดับการศึกษา'), 'higher')
  await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
  await user.type(screen.getByLabelText('อีเมล'), 'Thanakorn@Example.com')
  await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
}

describe('RegisterPage', () => {
  it('creates the account with role metadata, verifies the code, and welcomes the user', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: true, data: undefined })
    vi.mocked(verifySignupOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'สร้างบัญชี' }))
    expect(signUp).toHaveBeenCalledWith({
      email: 'thanakorn@example.com',
      password: 'secret123',
      meta: { role: 'learner', first_name: 'ธนกร', last_name: 'ศรีวัฒน์', education_level: 'higher', university: undefined, position: undefined, consent_version: 'v1' },
    })
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'ยืนยันอีเมล' }))
    expect(verifySignupOtp).toHaveBeenCalledWith('thanakorn@example.com', '123456')
    expect(await screen.findByText('ยินดีต้อนรับสู่ CertChain!')).toBeInTheDocument()
    expect(sessionStorage.getItem('register-draft')).toBeNull()
  })

  it('shows the signup error and stays on the account step', async () => {
    vi.mocked(signUp).mockResolvedValue({ ok: false, code: 'email_already_registered' })
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await user.click(screen.getByLabelText(/ยอมรับ/))
    await user.click(screen.getByRole('button', { name: 'สร้างบัญชี' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('อีเมลนี้มีบัญชีอยู่แล้ว')
  })

  it('never stores the password in the draft', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><RegisterPage /></MemoryRouter>)
    await fillUntilAccount(user)
    await waitFor(() => expect(sessionStorage.getItem('register-draft')).toContain('Thanakorn@Example.com'))
    expect(sessionStorage.getItem('register-draft')).not.toContain('secret123')
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (modules missing).

- [ ] **Step 2: Implement `consent.ts` and `validation.ts`**

`apps/web/src/lib/consent.ts`:
```ts
// Bump when /terms or /privacy text changes; stored on profiles.consent_version at signup.
export const CONSENT_VERSION = 'v1'
```

`apps/web/src/features/auth/register/validation.ts`:
```ts
import { z } from 'zod'
import { CONSENT_VERSION } from '../../../lib/consent'
import type { SignUpMeta } from '../authService'

export type RegisterData = {
  role: '' | 'learner' | 'educator'
  first_name: string
  last_name: string
  education_level: '' | 'secondary' | 'higher' | 'other'
  university: string
  position: string
  email: string
  password: string
  consent: boolean
}

export const EMPTY_REGISTER: RegisterData = {
  role: '', first_name: '', last_name: '', education_level: '', university: '', position: '', email: '', password: '', consent: false,
}

export function validateRole(d: RegisterData): true | string {
  return d.role ? true : 'register_role_required'
}

export function validatePersonal(d: RegisterData): true | string {
  if (!d.first_name.trim() || !d.last_name.trim()) return 'name_required'
  if (d.role === 'learner' && !d.education_level) return 'education_level_required'
  if (d.role === 'educator' && !d.position.trim()) return 'position_required'
  return true
}

/** Mirrors Supabase `minimum_password_length = 8` + `letters_digits`. */
export function isPasswordAcceptable(pw: string): boolean {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw)
}

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (!isPasswordAcceptable(pw)) return 0
  const long = pw.length >= 12 ? 1 : 0
  const mixed = /[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw) ? 1 : 0
  return (1 + long + mixed) as 1 | 2 | 3
}

export function validateAccount(d: RegisterData): true | string {
  if (!z.email().safeParse(d.email.trim()).success) return 'invalid_email'
  if (!isPasswordAcceptable(d.password)) return 'weak_password'
  if (!d.consent) return 'consent_required'
  return true
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function toSignUpMeta(d: RegisterData): SignUpMeta {
  const learner = d.role === 'learner'
  return {
    role: learner ? 'learner' : 'educator',
    first_name: d.first_name.trim(),
    last_name: d.last_name.trim(),
    education_level: learner && d.education_level ? d.education_level : undefined,
    university: d.university.trim() || undefined,
    position: learner ? undefined : d.position.trim() || undefined,
    consent_version: CONSENT_VERSION,
  }
}
```

- [ ] **Step 3: Implement `registerSteps.tsx` and `RegisterPage.tsx`**

`apps/web/src/features/auth/register/registerSteps.tsx`:
```tsx
import { Link } from 'react-router-dom'
import { TextField } from '../../../components/ui/TextField'
import type { WizardStep } from '../../../components/wizard/Wizard'
import { resendSignupOtp, signUp, verifySignupOtp } from '../authService'
import { OtpForm } from '../OtpForm'
import { normalizeEmail, passwordStrength, toSignUpMeta, validateAccount, validatePersonal, validateRole, type RegisterData } from './validation'

const ROLE_CARDS = [
  { value: 'learner', title: 'นักเรียน/นักศึกษา', desc: 'เก็บผลงานและใบรับรองที่ได้รับไว้ในแฟ้มสะสมผลงาน แชร์ให้ผู้อื่นตรวจสอบได้' },
  { value: 'educator', title: 'ครู/อาจารย์', desc: 'มีแฟ้มสะสมผลงานของตัวเอง และออกใบรับรองในนามสถาบันได้เมื่อได้รับสิทธิ์' },
] as const

const STRENGTH_LABEL = ['ยังไม่ผ่านเกณฑ์', 'พอใช้', 'ดี', 'แข็งแรง'] as const

const selectClass = 'min-h-11 rounded-md border border-rule bg-surface px-3 text-base'
const linkButton = 'inline-flex min-h-11 items-center rounded-md px-4 font-medium'

export const registerSteps: WizardStep<RegisterData>[] = [
  {
    id: 'role',
    title: 'เลือกบทบาท',
    description: 'บทบาทกำหนดเมนูและสิ่งที่คุณทำได้ในระบบ',
    validate: validateRole,
    render: ({ data, setData }) => (
      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="sr-only">บทบาท</legend>
        {ROLE_CARDS.map((card) => (
          <label
            key={card.value}
            className="flex cursor-pointer flex-col gap-2 rounded-lg border-2 border-rule p-4 has-[:checked]:border-ink has-[:checked]:bg-surface-sunk has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus"
          >
            <input type="radio" name="role" value={card.value} checked={data.role === card.value} onChange={() => setData({ role: card.value })} className="sr-only" />
            <span className="font-display text-xl">{card.title}</span>
            <span className="text-ink-soft">{card.desc}</span>
          </label>
        ))}
      </fieldset>
    ),
  },
  {
    id: 'personal',
    title: 'ข้อมูลส่วนตัว',
    description: 'ชื่อนี้จะแสดงบนใบรับรองที่คุณได้รับ',
    validate: validatePersonal,
    render: ({ data, setData }) => (
      <div className="flex flex-col gap-4">
        <TextField label="ชื่อ" autoComplete="given-name" value={data.first_name} onChange={(e) => setData({ first_name: e.target.value })} />
        <TextField label="นามสกุล" autoComplete="family-name" value={data.last_name} onChange={(e) => setData({ last_name: e.target.value })} />
        {data.role === 'learner' ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="education_level" className="font-medium">ระดับการศึกษา</label>
            <select id="education_level" className={selectClass} value={data.education_level} onChange={(e) => setData({ education_level: e.target.value as RegisterData['education_level'] })}>
              <option value="">เลือกระดับการศึกษา</option>
              <option value="secondary">มัธยมศึกษา</option>
              <option value="higher">อุดมศึกษา</option>
              <option value="other">อื่น ๆ</option>
            </select>
          </div>
        ) : (
          <TextField label="ตำแหน่ง" hint="เช่น ครู, อาจารย์, ผู้ช่วยศาสตราจารย์" value={data.position} onChange={(e) => setData({ position: e.target.value })} />
        )}
        <TextField
          label={data.role === 'learner' ? 'สถานศึกษา (ไม่บังคับ)' : 'สถานศึกษาที่สังกัด (ไม่บังคับ)'}
          autoComplete="organization"
          value={data.university}
          onChange={(e) => setData({ university: e.target.value })}
        />
      </div>
    ),
  },
  {
    id: 'account',
    title: 'ตั้งค่าบัญชี',
    description: 'ใช้อีเมลและรหัสผ่านนี้เข้าสู่ระบบ ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลนี้',
    nextLabel: 'สร้างบัญชี',
    validate: async (data) => {
      const check = validateAccount(data)
      if (check !== true) return check
      const result = await signUp({ email: normalizeEmail(data.email), password: data.password, meta: toSignUpMeta(data) })
      return result.ok ? true : result.code
    },
    render: ({ data, setData }) => {
      const strength = passwordStrength(data.password)
      return (
        <div className="flex flex-col gap-4">
          <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={data.email} onChange={(e) => setData({ email: e.target.value })} />
          <TextField
            label="รหัสผ่าน"
            type="password"
            autoComplete="new-password"
            hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข"
            value={data.password}
            onChange={(e) => setData({ password: e.target.value })}
          />
          <div className="flex items-center gap-3" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {[1, 2, 3].map((n) => <span key={n} className={`h-2 flex-1 rounded-sm ${strength >= n ? 'bg-ink' : 'bg-rule'}`} />)}
            </div>
            <span className="text-sm">ความปลอดภัยของรหัสผ่าน: {STRENGTH_LABEL[strength]}</span>
          </div>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={data.consent} onChange={(e) => setData({ consent: e.target.checked })} />
            <span>
              ฉันยอมรับ <Link to="/terms" target="_blank" className="underline">เงื่อนไขการใช้งาน</Link> และ{' '}
              <Link to="/privacy" target="_blank" className="underline">นโยบายความเป็นส่วนตัว</Link>
            </span>
          </label>
        </div>
      )
    },
  },
  {
    id: 'verify',
    title: 'ยืนยันอีเมล',
    description: 'กรอกรหัสยืนยัน 6 หลักจากอีเมล เพื่อยืนยันว่าอีเมลนี้เป็นของคุณ',
    lockBack: true,
    ownControls: true,
    render: ({ data, next }) => {
      const email = normalizeEmail(data.email)
      return (
        <OtpForm
          email={email}
          submitLabel="ยืนยันอีเมล"
          verify={(token) => verifySignupOtp(email, token)}
          resend={() => resendSignupOtp(email)}
          onVerified={() => void next()}
        />
      )
    },
  },
  {
    id: 'done',
    title: 'เสร็จสิ้น',
    description: 'บัญชีของคุณพร้อมใช้งานแล้ว',
    final: true,
    render: () => (
      <div className="flex flex-col gap-4">
        <p className="font-display text-3xl">ยินดีต้อนรับสู่ CertChain!</p>
        <p>เริ่มจากสิ่งที่คุณต้องการได้เลย</p>
        <div className="flex flex-wrap gap-3">
          <Link to="/me/profile" className={`${linkButton} bg-ink text-surface`}>เติมข้อมูลส่วนตัว</Link>
          <Link to="/me/upload" className={`${linkButton} border border-rule bg-surface`}>อัปโหลดผลงานแรก</Link>
          <Link to="/me/institutions" className={`${linkButton} border border-rule bg-surface`}>เข้าร่วมสถาบัน</Link>
        </div>
      </div>
    ),
  },
]
```

`apps/web/src/features/auth/register/RegisterPage.tsx`:
```tsx
import { Link } from 'react-router-dom'
import { Wizard } from '../../../components/wizard/Wizard'
import { registerSteps } from './registerSteps'
import { EMPTY_REGISTER } from './validation'

export function RegisterPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-8">
      <h1 className="font-display text-3xl">สมัครใช้งาน</h1>
      <Wizard steps={registerSteps} initial={EMPTY_REGISTER} storageKey="register-draft" draftOmit={['password']} />
      <p>มีบัญชีอยู่แล้ว <Link to="/login" className="underline">เข้าสู่ระบบ</Link></p>
    </main>
  )
}
```

In `apps/web/src/app/router.tsx`:
- Add the import: `import { RegisterPage } from '../features/auth/register/RegisterPage'`.
- Add the entry after the `/terms` route: `{ path: '/register', element: <RegisterPage /> },`.

- [ ] **Step 4: Run tests, lint, typecheck**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src
git commit -m "feat(auth): five-step register wizard with consent and email code" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Login, staff login, second-step page, local end-to-end check

**Files:**
- Create:
  - `apps/web/src/features/auth/LoginPage.tsx`, `LoginPage.test.tsx`
  - `apps/web/src/features/auth/LoginOtpPage.tsx`, `LoginOtpPage.test.tsx`
- Modify: `apps/web/src/app/router.tsx`, possibly `apps/web/src/features/auth/session.ts` (`OTP_METHODS` only, see Step 6)

**Interfaces:**
- Consumes:
  - From Task 6: `signInWithPassword`, `sendLoginOtp`, `verifyLoginOtp`, `verifySignupOtp`, `resendSignupOtp`, `fetchAuthBundle`, `signOut`, `needsOtp`, `isStaff`, `homePath`, `useAuth`, `RequireSession`.
  - From Task 8: `OtpForm`, `AuthCard`.
  - From Task 5: `TextField`, `Button`, `FormError`.
- Produces:
  - Routes `/login`, `/admin/login`, `/login/otp`.
  - Navigation state: `{ from?: string; sent?: boolean }`.

**Flow:**
1. Password sign-in (session `amr = password`).
2. Load profile and memberships. Reject a missing or suspended profile, or a non-staff account on `/admin/login`.
3. If `needsOtp`, send the login code and go to `/login/otp`. Otherwise go to `from ?? homePath`.
4. On `/login/otp`, verify the code (session `amr = otp`) and go to `from ?? homePath`.
5. An unconfirmed account on `/login` gets the signup code and confirms inline.

- [ ] **Step 1: Write failing tests**

`apps/web/src/features/auth/LoginPage.test.tsx`:
```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { LoginPage } from './LoginPage'
import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut } from './authService'
import type { Profile } from './session'

vi.mock('./authService', () => ({
  signInWithPassword: vi.fn(),
  sendLoginOtp: vi.fn(),
  fetchAuthBundle: vi.fn(),
  signOut: vi.fn(),
  resendSignupOtp: vi.fn(),
  verifySignupOtp: vi.fn(),
}))

const profile = (over: Partial<Profile> = {}) => ({ id: 'u1', role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile

function renderLogin(variant: 'user' | 'admin' = 'user') {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage variant={variant} />} />
        <Route path="/login/otp" element={<p>OTP PAGE</p>} />
        <Route path="/me/dashboard" element={<p>ME HOME</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('อีเมล'), 'A@B.co')
  await user.type(screen.getByLabelText('รหัสผ่าน'), 'secret123')
  await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    vi.mocked(sendLoginOtp).mockResolvedValue({ ok: true, data: undefined })
  })

  it('shows the message for wrong credentials', async () => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: false, code: 'invalid_credentials' })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  })

  it('sends a learner without the second step straight home', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(signInWithPassword).toHaveBeenCalledWith('a@b.co', 'secret123')
    expect(await screen.findByText('ME HOME')).toBeInTheDocument()
  })

  it('sends the code and moves to the second step for an institution admin', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile({ role: 'institution_admin' }), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(sendLoginOtp).toHaveBeenCalledWith('a@b.co')
    expect(await screen.findByText('OTP PAGE')).toBeInTheDocument()
  })

  it('refuses non-staff on the staff login and signs out', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile(), memberships: [] })
    const user = userEvent.setup()
    renderLogin('admin')
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ไม่ใช่บัญชีเจ้าหน้าที่ระบบ')
    expect(signOut).toHaveBeenCalled()
  })

  it('refuses suspended accounts', async () => {
    vi.mocked(fetchAuthBundle).mockResolvedValue({ profile: profile({ is_active: false }), memberships: [] })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้ถูกระงับ')
  })

  it('switches to email confirmation for unconfirmed accounts', async () => {
    vi.mocked(signInWithPassword).mockResolvedValue({ ok: false, code: 'email_not_confirmed' })
    vi.mocked(resendSignupOtp).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderLogin()
    await submit(user)
    expect(resendSignupOtp).toHaveBeenCalledWith('a@b.co')
    expect(await screen.findByRole('button', { name: 'ยืนยันอีเมล' })).toBeInTheDocument()
  })
})
```

`apps/web/src/features/auth/LoginOtpPage.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from './useAuth'
import { LoginOtpPage } from './LoginOtpPage'
import { sendLoginOtp, verifyLoginOtp } from './authService'
import type { Profile } from './session'

vi.mock('./authService', () => ({ sendLoginOtp: vi.fn(), verifyLoginOtp: vi.fn(), signOut: vi.fn() }))

const auth: AuthState = {
  session: { access_token: `x.${btoa(JSON.stringify({ amr: [{ method: 'password' }] }))}.y`, user: { id: 'u1', email: 'boss@b.co' } } as Session,
  profile: { id: 'u1', role: 'super_admin', two_factor_enabled: true, is_active: true } as Profile,
  memberships: [],
  otpVerified: false,
  loading: false,
}

function renderOtp(state: { from?: string; sent?: boolean }) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[{ pathname: '/login/otp', state }]}>
        <Routes>
          <Route path="/login/otp" element={<LoginOtpPage />} />
          <Route path="/admin/users" element={<p>USERS</p>} />
          <Route path="/admin/dashboard" element={<p>ADMIN HOME</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('LoginOtpPage', () => {
  it('verifies the code and returns to where the user was going', async () => {
    vi.mocked(verifyLoginOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
    const user = userEvent.setup()
    renderOtp({ from: '/admin/users', sent: true })
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    expect(verifyLoginOtp).toHaveBeenCalledWith('boss@b.co', '123456')
    expect(await screen.findByText('USERS')).toBeInTheDocument()
  })

  it('offers to send the code when it was not sent yet', async () => {
    vi.mocked(sendLoginOtp).mockResolvedValue({ ok: true, data: undefined })
    const user = userEvent.setup()
    renderOtp({})
    await user.click(screen.getByRole('button', { name: 'ส่งรหัสยืนยันไปที่อีเมล' }))
    expect(sendLoginOtp).toHaveBeenCalledWith('boss@b.co')
    expect(await screen.findByLabelText('รหัสหลักที่ 1')).toBeInTheDocument()
  })
})
```

Run: `pnpm -C apps/web test`. Expected: FAIL (modules missing).

- [ ] **Step 2: Implement `LoginPage.tsx`**

```tsx
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { AuthCard } from './AuthCard'
import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut, verifySignupOtp } from './authService'
import { OtpForm } from './OtpForm'
import { homePath, isStaff, needsOtp } from './session'

type Variant = 'user' | 'admin'

export function LoginPage({ variant = 'user' }: { variant?: Variant }) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null)

  /** After a valid password (or a fresh signup confirmation): enforce account state and the second step. */
  const proceed = async (userId: string, mail: string, otpDone: boolean) => {
    const { profile, memberships } = await fetchAuthBundle(userId)
    const reject = async (code: string) => {
      await signOut()
      setError(code)
    }
    if (!profile) return reject('profile_missing')
    if (!profile.is_active) return reject('account_suspended')
    if (variant === 'admin' && !isStaff(profile.role)) return reject('not_staff_account')
    if (!otpDone && needsOtp(profile, memberships)) {
      const sent = await sendLoginOtp(mail)
      if (!sent.ok) return setError(sent.code)
      navigate('/login/otp', { state: { from, sent: true } })
      return
    }
    navigate(from ?? homePath(profile), { replace: true })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const mail = email.trim().toLowerCase()
      const result = await signInWithPassword(mail, password)
      if (result.ok) {
        await proceed(result.data.userId, mail, false)
      } else if (result.code === 'email_not_confirmed') {
        const resent = await resendSignupOtp(mail)
        if (resent.ok) setConfirmEmail(mail)
        else setError(resent.code)
      } else {
        setError(result.code)
      }
    } catch {
      setError('network_error')
    } finally {
      setBusy(false)
    }
  }

  if (confirmEmail) {
    return (
      <AuthCard title="ยืนยันอีเมลก่อนเข้าสู่ระบบ">
        <OtpForm
          email={confirmEmail}
          submitLabel="ยืนยันอีเมล"
          verify={(token) => verifySignupOtp(confirmEmail, token)}
          resend={() => resendSignupOtp(confirmEmail)}
          onVerified={({ userId }) => void proceed(userId, confirmEmail, true)}
        />
        <FormError code={error} />
      </AuthCard>
    )
  }

  return (
    <AuthCard title={variant === 'admin' ? 'เข้าสู่ระบบสำหรับเจ้าหน้าที่ระบบ' : 'เข้าสู่ระบบ'}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField label="อีเมล" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="รหัสผ่าน" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <FormError code={error} />
        <Button type="submit" loading={busy}>เข้าสู่ระบบ</Button>
      </form>
      {variant === 'user' && <p>ยังไม่มีบัญชี <Link to="/register" className="underline">สมัครใช้งาน</Link></p>}
    </AuthCard>
  )
}
```

- [ ] **Step 3: Implement `LoginOtpPage.tsx`**

```tsx
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { AuthCard } from './AuthCard'
import { sendLoginOtp, signOut, verifyLoginOtp } from './authService'
import { OtpForm } from './OtpForm'
import { homePath } from './session'
import { useAuth } from './useAuth'

export function LoginOtpPage() {
  const { session, profile, otpVerified } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { from?: string; sent?: boolean } | null
  const [sent, setSent] = useState(Boolean(state?.sent))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const email = session?.user.email ?? ''
  const destination = state?.from ?? (profile ? homePath(profile) : '/')

  if (otpVerified && profile) return <Navigate to={destination} replace />

  const useOtherAccount = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const send = async () => {
    setBusy(true)
    setError(null)
    const result = await sendLoginOtp(email)
    setBusy(false)
    if (result.ok) setSent(true)
    else setError(result.code)
  }

  return (
    <AuthCard title="การยืนยัน 2 ขั้นตอน">
      {sent ? (
        <OtpForm
          email={email}
          submitLabel="เข้าสู่ระบบ"
          verify={(token) => verifyLoginOtp(email, token)}
          resend={() => sendLoginOtp(email)}
          onVerified={() => navigate(destination, { replace: true })}
        />
      ) : (
        <>
          <p>บัญชีนี้ต้องยืนยันด้วยรหัสยืนยัน 6 หลักทางอีเมลทุกครั้งที่เข้าสู่ระบบ</p>
          <FormError code={error} />
          <Button loading={busy} onClick={() => void send()}>ส่งรหัสยืนยันไปที่อีเมล</Button>
        </>
      )}
      <Button variant="secondary" onClick={() => void useOtherAccount()}>ใช้บัญชีอื่น</Button>
    </AuthCard>
  )
}
```

Wire the routes in `apps/web/src/app/router.tsx`:
- Add imports for `LoginPage`, `LoginOtpPage`, and `RequireSession`.
- Add these entries after `/register`:
```tsx
  { path: '/login', element: <LoginPage /> },
  { path: '/login/otp', element: <RequireSession><LoginOtpPage /></RequireSession> },
  { path: '/admin/login', element: <LoginPage variant="admin" /> },
```

- [ ] **Step 4: Run tests, lint, typecheck, build**

Run:
```bash
pnpm -C apps/web test && pnpm -C apps/web lint && pnpm -C apps/web typecheck && pnpm -C apps/web build
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src
git commit -m "feat(auth): password login with email-code second step, staff login, unconfirmed-account recovery" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 6: Local end-to-end check against the local stack (Docker)**

1. Write the local keys to a git-ignored root `.env.local` (Bash):
   ```bash
   pnpm exec supabase status -o env | sed -n 's/^API_URL=/VITE_SUPABASE_URL=/p; s/^ANON_KEY=/VITE_SUPABASE_ANON_KEY=/p' > .env.local
   ```
   Then confirm the file is ignored: `git check-ignore .env.local` must print `.env.local`.
2. `pnpm db:reset`, then seed as in Task 4 Step 4.
3. `pnpm -C apps/web dev`. In the browser pane at `http://localhost:5173`:
   - **a. Register.** Complete `/register` as a learner with `newlearner@certchain.test`. Read the 6-digit code at Mailpit, `http://127.0.0.1:54324`. Expect the welcome screen. `/me/dashboard` opens and the sidebar shows "แฟ้มสะสมผลงานของฉัน".
   - **b. Check the session method.** In the browser console, read `amr` from the stored session:
     ```js
     JSON.parse(atob(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('-auth-token')))).access_token.split('.')[1])).amr
     ```
     If the method after a signup code is not in `OTP_METHODS` (`session.ts`), add it. Note the observed values in the commit body.
   - **c. Staff login.** Log out, then log in at `/admin/login` as `superadmin@certchain.test`. Expect `/login/otp`. Enter the code from Mailpit and expect `/admin/dashboard`. Open a new tab at `/admin/dashboard`: you should still be logged in, with no code prompt.
   - **d. Wrong zone.** Log in at `/login` as `learner4@certchain.test`, then open `/admin/dashboard`. Expect "คุณไม่มีสิทธิ์เข้าถึงหน้านี้".
   - **e. Issuer.** Log in as `educator2@certchain.test` (an issuer). The code step is required. The sidebar lists "มหาวิทยาลัยตัวอย่าง". Inside it, "ออกใบรับรอง" is visible and "สมาชิก" is not.
4. If `OTP_METHODS` changed: run `pnpm -C apps/web test`, then commit:
   ```bash
   git commit -am "fix(auth): accept observed amr method for signup confirmation" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
   ```

---

### Task 11: Records — ER diagram, decisions, deviations, docs sync

**Files:**
- Create: `docs/database.md`
- Modify: `DECISIONS.md`, `PROJECT_PLAN.md` (§5 top note, §15.8 note), `WORKFLOW.md` (Phase 1 §1.3–1.5), `PROGRESS.md`

**Interfaces:**
- Consumes: the final state of Tasks 1–10.
- Produces: the documents that THESIS_MAP Phase 1 asks for (ER diagram + table descriptions). Docs now match the code (CLAUDE.md "ห้ามปล่อยให้เอกสารกับโค้ดจริงไม่ตรงกัน").

- [ ] **Step 1: Write `docs/database.md`**

```markdown
# ฐานข้อมูล CertChain (Phase 1)

> ที่มา: `supabase/migrations/0001_init.sql`, `0002_extensions.sql` — แก้ schema ต้องแก้ไฟล์นี้ด้วย
> ใช้ประกอบบทที่ 3 (ER diagram + ตารางอธิบาย) และภาคผนวก

## ER diagram

```mermaid
erDiagram
  auth_users ||--|| profiles : "สร้างอัตโนมัติเมื่อสมัคร"
  profiles ||--o{ institutions : "owner_id"
  institutions ||--o{ institution_members : ""
  profiles ||--o{ institution_members : "user_id"
  institutions ||--o{ invitations : ""
  profiles ||--o| wallets : ""
  institutions ||--o{ certificates : ""
  profiles ||--o{ certificates : "student_id / issued_by"
  certificate_templates |o--o{ certificates : "template_id"
  institutions ||--o{ certificate_templates : ""
  profiles ||--o{ portfolio_items : "student_id"
  institutions ||--o{ verification_requests : ""
  institutions ||--o{ institution_docs : ""
  institutions ||--o{ issue_jobs : ""
  issue_jobs ||--o{ issue_job_items : ""
  certificates |o--o{ issue_job_items : "certificate_id"
  profiles ||--o{ notifications : ""
  profiles ||--o{ login_events : ""
```

ตารางที่ไม่มีความสัมพันธ์: `audit_logs` (อ้างถึงสิ่งต่าง ๆ ผ่าน `target_type`+`target_id`), `chain_txs` (`ref_id`), `system_wallet_state` (แถวเดียว), `rate_limits`, `system_config`

## คำอธิบายตาราง

| ตาราง | เก็บอะไร | ใครเขียน |
|---|---|---|
| `profiles` | ข้อมูลผู้ใช้ทุกบทบาท, บทบาท, ความเป็นส่วนตัว, การยินยอม | ผู้ใช้แก้ได้เฉพาะคอลัมน์ข้อมูลส่วนตัว; บทบาท/สถานะผ่าน API |
| `institutions` | สถาบันผู้ออกใบรับรอง + สถานะอนุมัติ | ผู้ดูแลสถาบันแก้ข้อมูลทั่วไป; สร้าง/อนุมัติผ่าน API |
| `institution_members` | สมาชิกในสถาบัน + บทบาทในสถาบัน | ผู้ใช้ส่งคำขอเข้าร่วมได้; อื่น ๆ ผ่าน API |
| `invitations` | รหัส/ลิงก์เชิญเข้าสถาบัน | API |
| `wallets` | กระเป๋าดิจิทัลของบัญชี (กุญแจเข้ารหัส) | API เท่านั้น — ไคลเอนต์อ่านไม่ได้ |
| `certificates` | ใบรับรอง (สำเนาจากบล็อกเชน) | API |
| `certificate_templates` | แม่แบบใบรับรองของสถาบัน | (Phase 6) |
| `portfolio_items` | ผลงานที่ผู้ใช้อัปโหลดเอง | อัปโหลดผ่าน API (สแกนไฟล์); เจ้าของแก้ชื่อ/ซ่อน/ลบได้ |
| `verification_requests` | คำขออนุมัติสถาบัน | API |
| `institution_docs` | หลักฐานยืนยันสถาบัน | API |
| `issue_jobs`, `issue_job_items` | งานออกใบรับรองหลายใบ + รายแถว | API |
| `chain_txs` | ทุกรายการบันทึกบนบล็อกเชน | API |
| `system_wallet_state` | nonce ของกระเป๋าระบบ (แถวเดียว) | API (`reserve_nonce`) |
| `notifications` | การแจ้งเตือนในแอป | API; ผู้ใช้กดอ่านแล้วได้ |
| `login_events` | ประวัติการเข้าสู่ระบบ | API |
| `audit_logs` | ประวัติการทำรายการ | API |
| `rate_limits` | ตัวนับจำกัดความถี่ | API (`check_rate_limit`) |
| `system_config` | ค่าตั้งระบบ | API |

## ความปลอดภัยระดับแถว (สรุป — รายละเอียดใน `supabase/tests/*.test.sql`)
- ทุกตารางเปิด RLS และปิดสิทธิ์เขียนของไคลเอนต์เป็นค่าเริ่มต้น เปิดทีละคอลัมน์ด้วย `GRANT` (D-010)
- การทดสอบ pgTAP ครอบคลุม: ผู้เรียน, สมาชิกสถาบัน, เจ้าของสถาบัน, เจ้าหน้าที่ระบบ, ผู้ไม่เข้าสู่ระบบ — ใช้เป็นตาราง RLS matrix ในบทที่ 4 (การทดลองที่ 5)
```

- [ ] **Step 2: Add decisions and deviations to `DECISIONS.md`**

Append these rows to the "การตัดสินใจระหว่างทาง" table, after D-008. Leave D-009 for the Phase 0 Vercel duration.
```markdown
| D-010 | 2026-10-06 | สิทธิ์เขียนของไคลเอนต์ | ปิดเป็นค่าเริ่มต้น เปิดทีละคอลัมน์ด้วย `GRANT`; policy ของเจ้าหน้าที่เป็น select อย่างเดียว; signup รับบทบาทได้แค่ learner/educator; การเขียนสิทธิ์สูงทั้งหมดผ่าน API (service role) | ตาม §5 เดิม: ผู้ใช้แก้ `role`/`is_active` ตัวเองได้, ผู้ดูแลสถาบันอนุมัติสถาบันตัวเองได้, platform_admin เลื่อนตัวเองเป็น super_admin ได้, สมัครด้วย `role: super_admin` ได้ | PROJECT_PLAN §5 (หมายเหตุหัวข้อ), `docs/database.md`, เล่มบท 3 |
| D-011 | 2026-10-06 | สถานะ "ยืนยัน 2 ขั้นตอนแล้ว" | อ่านจาก claim `amr` ใน JWT ของ session (`otp` = ยืนยันด้วยรหัสแล้ว) | flag ใน sessionStorage (§15.8): หายเมื่อเปิดแท็บใหม่ ขัดเกณฑ์ผ่าน Phase 1 และ API ตรวจซ้ำไม่ได้ — **ข้อจำกัดที่ต้องเขียนในเล่ม:** รหัสทางอีเมลเป็น "ปัจจัยที่สอง" เฉพาะในฝั่ง UI; ผู้ที่เข้าถึงอีเมลได้ขอรหัสเข้าสู่ระบบได้โดยไม่ต้องใช้รหัสผ่าน จึงต้องบังคับยืนยันตัวตนซ้ำ (reauth) ก่อนทุกรายการสำคัญใน Phase 3 และเสนอ TOTP เป็นงานอนาคต | PROJECT_PLAN §10.1, §15.8; เล่มบท 3, 5 |
| D-012 | 2026-10-06 | ทดสอบ RLS | pgTAP (`supabase/tests/*.test.sql`) รันบน Supabase local และใน CI ทุก PR | `scripts/test-rls.ts` ยิงโปรเจกต์จริง: ต้องมี secret ใน CI และทิ้งข้อมูลขยะ | WORKFLOW 1.5 |
```

Append to the Deviation Log:
```markdown
| 2026-10-06 | helper ชื่อ `current_role()` (§5) | `my_role()` | `current_role` เป็นคำสงวนของ PostgreSQL สร้างฟังก์ชันชื่อนี้ไม่ได้ | ✅ หมายเหตุ §5 |
| 2026-10-06 | storage policy ให้เจ้าของอัปไฟล์เองได้ (§5) | ยังไม่มี policy บน `storage.objects`; อัปโหลดทุกชนิดผ่าน API | ต้องผ่านด่านสแกนไฟล์ §12.13 ก่อนเสมอ; ไฟล์ private ใช้ signed URL | ✅ หมายเหตุ §5 |
| 2026-10-06 | policy อ่านสาธารณะของ `profiles`/`portfolio_items` (§5) | ตัดออกชั่วคราว ทำ view + ฟังก์ชันค้นด้วย slug ใน Phase 7 | policy เดิมเปิดอีเมล/ที่อยู่ และผลงานของคนที่ตั้งเป็นส่วนตัว | ✅ หมายเหตุ §5 |
| 2026-10-06 | สิทธิ์เขียน `certificate_templates`, `institution_docs`, `system_config` จากไคลเอนต์ (§5) | ปิดไว้ก่อน เปิดใน Phase ที่สร้างหน้านั้น (6, 7) พร้อมเทสต์ | ไม่เปิดสิทธิ์ที่ยังไม่มีคนใช้ | ✅ หมายเหตุ §5 |
| 2026-10-06 | seed สร้าง `system_wallet_state` (WORKFLOW 1.3) | ย้ายไป Phase 2 หลัง deploy | ต้องอ่าน nonce จากเชน | ✅ WORKFLOW 1.3 |
| 2026-10-06 | frontend เรียก `create-wallet` (stub 501) หลังยืนยันอีเมล (WORKFLOW 1.4) | ยังไม่เรียก; Phase 3 ทำ route จริงแบบ idempotent แล้วเรียกตอนเข้าแดชบอร์ดครั้งแรก | stub ไม่มีประโยชน์ต่อผู้ใช้ | ✅ WORKFLOW 1.4 |
| 2026-10-06 | toast + `notifyResult()` (§15.14) | Phase 1 แจ้งผลด้วยกล่องข้อความในฟอร์ม (`FormError`) ซึ่งใช้ `messages.ts` เดียวกัน; toast ทำพร้อม shadcn ใน Phase 5 | Phase 1 มีแค่ฟอร์ม auth ซึ่งแสดงผลในหน้า | ✅ WORKFLOW 1.4 |
```

- [ ] **Step 3: Sync `PROJECT_PLAN.md`**

Insert directly under the `## 5. Database Schema (PostgreSQL / Supabase)` heading:
```markdown
> **⚠️ ของจริงอยู่ที่ `supabase/migrations/` (อัปเดต 2026-10-06)** — SQL ด้านล่างคือร่างแรก ต่างจากของจริงตาม DECISIONS **D-010** และ Deviation Log วันที่ 2026-10-06: `current_role()`→`my_role()`, policy เจ้าหน้าที่เป็น select อย่างเดียว, สิทธิ์เขียนไคลเอนต์เปิดทีละคอลัมน์ด้วย `GRANT`, signup รับบทบาทได้แค่ learner/educator, ยังไม่มี policy อ่านสาธารณะและ storage policy; ภาพรวมอยู่ใน `docs/database.md`
```

Insert directly under the `### 15.8 Frontend — `useAuth` + guards (โครง)` heading:
```markdown
> **อัปเดต 2026-10-06 (D-011):** `otpVerified` คำนวณจาก claim `amr` ใน JWT (`features/auth/session.ts`) ไม่ใช้ sessionStorage; ของจริงอยู่ที่ `apps/web/src/features/auth/`
```

- [ ] **Step 4: Sync `WORKFLOW.md` Phase 1**

- In §1.3, replace the seed bullet's `system_wallet_state (address จาก .env, next_nonce จากเชน)` with `(system_wallet_state ย้ายไป Phase 2)`. Replace `รัน \`pnpm tsx scripts/seed.ts\`` with `รัน \`pnpm -C apps/api seed\` (dev: \`--dev\`)`.
- In §1.4 item 5, replace `→ เรียก \`create-wallet\` (stub 501 ไปก่อน) →` with `→`.
- In §1.4 item 6, replace `(flag \`otpVerified\` ใน sessionStorage)` with `(สถานะอ่านจาก JWT \`amr\` — D-011)`.
- Replace §1.5 body with:
  `- pgTAP: \`supabase/tests/*.test.sql\` (\`pnpm db:test\`, รันใน CI ทุก PR) — ครอบคลุมผู้เรียน/สมาชิก/เจ้าของสถาบัน/เจ้าหน้าที่/ผู้ไม่เข้าสู่ระบบ (D-012)`
- In "✅ ผ่านเมื่อ", replace `\`test-rls.ts\` PASS ทุกข้อ` with `\`pnpm db:test\` ผ่านทุกข้อ (local + CI)`.

- [ ] **Step 5: Update `PROGRESS.md`**

- Set the "อัปเดตล่าสุด" date to today.
- Set "Phase" to `1 — Database + Auth + OTP`.
- Set "กำลังทำ" to `Phase 1 ตาม docs/superpowers/plans/2026-10-06-phase-1-db-auth.md (Task 1–11 เสร็จ)`.
- Set "งานถัดไป" to `Task 12 (👤 ต่อโปรเจกต์จริง)`.
- Set table row `1 DB + Auth` to `🔄`.

- [ ] **Step 6: Commit**

```bash
git add docs/database.md DECISIONS.md PROJECT_PLAN.md WORKFLOW.md PROGRESS.md
git commit -m "docs: ER diagram, Phase 1 decisions and deviations, sync plan docs" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: 👤 Remote project rollout and Phase 1 checkpoint

> Needs Phase 0 Task 8 done: `.env` filled and `supabase link` done. Steps marked 👤 touch the user's accounts or keys and are run by the user, not an agent.

**Files:**
- Modify: `PROGRESS.md`, `THESIS_MAP.md` (tick items)

- [ ] **Step 1 (👤): Push migrations to the linked project**

```bash
pnpm exec supabase db push
```
Expected: lists `0001_init.sql` and `0002_extensions.sql`, then applies them.

- [ ] **Step 2 (🤖): Confirm remote types equal the committed ones (Bash)**

```bash
pnpm exec supabase gen types typescript --linked --schema public > /tmp/remote-types.ts && diff -u apps/web/src/types/database.ts /tmp/remote-types.ts
```
Expected: no diff. If they differ, stop and report. It means remote drift.

- [ ] **Step 3 (👤): Configure Auth in the Dashboard**

Follow `docs/setup-auth.md` item by item: email confirm, code settings, URLs, Resend SMTP, the three templates.

- [ ] **Step 4 (👤): Seed the super admin on the real project**

Add `SUPER_ADMIN_EMAIL` (your real email) and `SUPER_ADMIN_PASSWORD` to `.env`. Do not paste them in chat. Then run:
```bash
pnpm -C apps/api seed
```
Expected: `super_admin ready`.

- [ ] **Step 5 (👤): Point the web app at the real project**

- Root `.env` already has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Delete or rename `.env.local` so the real values win.
- For the deployed site, add the same two variables in Vercel → `certchain-web` → Settings → Environment Variables, then redeploy.

- [ ] **Step 6 (👤 with 🤖 watching): WORKFLOW Phase 1 pass criteria**

- [ ] Register with a real email. The code email arrives within 1 minute. After confirming, `/me` opens.
- [ ] `pnpm db:test` passes locally, and the `db` CI job is green on the PR.
- [ ] A learner opening `/admin` lands on `/403`. The super admin gets in after entering the code.
- [ ] Close and reopen the tab: the session persists. Logging out returns to the login page.
- [ ] 👤 Screenshots for the thesis (THESIS_MAP Phase 1), in Thai with realistic data: every register step, the code email, the code entry screen, `/403`.

- [ ] **Step 7 (🤖): Close the Phase after the user confirms**

- `PROGRESS.md`: Phase 1 row `✅` with date. Set "งานถัดไป" to Phase 2 (contract). The contract can start in parallel; see the WORKFLOW dependency graph.
- `THESIS_MAP.md`: tick the Phase 1 items collected. Remind the user of any missing screenshots.
- Commit: `docs: close Phase 1 checkpoint`, with the trailer.
- **Stop and wait for the user to confirm before Phase 2** (CLAUDE.md: never skip a checkpoint).
