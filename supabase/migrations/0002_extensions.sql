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
