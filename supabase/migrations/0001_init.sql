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
