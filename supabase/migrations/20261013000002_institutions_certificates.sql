create type public.member_role as enum ('owner','admin','issuer','member');
create type public.member_status as enum ('pending','active','removed');
create type public.inst_status as enum ('pending','approved','suspended','rejected');
create type public.cert_status as enum ('pending','verified','revoked','failed');
create type public.tx_status as enum ('pending','confirmed','failed');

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
  created_at timestamptz not null default now()
);

create table public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role public.member_role not null default 'member',
  status public.member_status not null default 'pending',
  department text,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, user_id)
);
create index on public.institution_members (user_id);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  address text not null unique,
  encrypted_private_key text not null,  -- AES-256-GCM, key = WALLET_ENC_KEY (Edge secrets only)
  created_at timestamptz not null default now()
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
  doc_hash text not null unique,        -- sha256 hex; unique = no duplicate issue
  ipfs_cid text,
  file_path text,
  status public.cert_status not null default 'pending',
  tx_hash_issue text,
  tx_hash_revoke text,
  revoke_reason text,
  expires_at timestamptz,
  contract_address text,
  idempotency_key uuid unique,
  issued_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.certificates (student_id);
create index on public.certificates (institution_id);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  title text,
  file_path text not null,              -- path in private bucket "portfolio"
  mime_type text,
  doc_hash text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  check (split_part(file_path, '/', 1) = student_id::text)
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  status public.inst_status not null default 'pending',
  note text,
  reject_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.login_events (
  id bigserial primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  email text,
  ip inet,
  user_agent text,
  success boolean not null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  meta jsonb,
  created_at timestamptz not null default now()
);

create table public.chain_txs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                   -- issue / revoke / approve_issuer
  ref_id uuid,
  tx_hash text unique,
  nonce bigint,
  status public.tx_status not null default 'pending',
  gas_used bigint,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create table public.system_wallet_state (
  id int primary key default 1 check (id = 1),
  address text not null,
  next_nonce bigint not null default 0
);

create table public.rate_limits (
  key text primary key,
  count int not null default 0,
  window_start timestamptz not null default now()
);

-- ===== RLS on =====
alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;
alter table public.wallets enable row level security;
alter table public.certificates enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.verification_requests enable row level security;
alter table public.login_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.chain_txs enable row level security;
alter table public.system_wallet_state enable row level security;
alter table public.rate_limits enable row level security;

-- Clients start with no table privileges; each grant below is deliberate.
revoke all on public.institutions, public.institution_members, public.wallets, public.certificates,
  public.portfolio_items, public.verification_requests, public.login_events, public.audit_logs,
  public.chain_txs, public.system_wallet_state, public.rate_limits
  from anon, authenticated;
revoke all on sequence public.login_events_id_seq, public.audit_logs_id_seq from anon, authenticated;

-- ===== membership helpers (read-only, safe for clients) =====
create function public.my_member_role(inst uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select member_role from public.institution_members
  where institution_id = inst and user_id = auth.uid() and status = 'active'
$$;

create function public.is_inst_admin(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin'), false)
$$;

create function public.can_issue(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin','issuer'), false)
    and exists (select 1 from public.institutions where id = inst and status = 'approved')
$$;

-- ===== institutions =====
create policy "inst: public read approved" on public.institutions
  for select to anon, authenticated using (status = 'approved');
create policy "inst: member read" on public.institutions
  for select to authenticated using (public.my_member_role(id) is not null or owner_id = (select auth.uid()));
create policy "inst: staff read" on public.institutions
  for select to authenticated using (public.is_platform_staff());
create policy "inst: admin update info" on public.institutions
  for update to authenticated using (public.is_inst_admin(id)) with check (public.is_inst_admin(id));
grant select on public.institutions to anon, authenticated;
-- status / approved_* / wallet_address / owner_id: Edge Function (service role) only
-- name is NOT client-updatable (anti-impersonation): renames go through an Edge Function that resets status to pending
grant update (contact_email, address, website, logo_url) on public.institutions to authenticated;

-- ===== institution_members (writes via Edge Function) =====
create policy "members: self read" on public.institution_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy "members: inst admin read" on public.institution_members
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "members: staff read" on public.institution_members
  for select to authenticated using (public.is_platform_staff());
grant select on public.institution_members to authenticated;

-- ===== certificates (writes via Edge Function; public verify via Edge Function) =====
create policy "certs: recipient read" on public.certificates
  for select to authenticated using (student_id = (select auth.uid()));
create policy "certs: issuer read" on public.certificates
  for select to authenticated using (issued_by = (select auth.uid()));
create policy "certs: inst admin read" on public.certificates
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "certs: staff read" on public.certificates
  for select to authenticated using (public.is_platform_staff());
grant select on public.certificates to authenticated;

-- ===== portfolio_items (owner CRUD) =====
create policy "portfolio: owner all" on public.portfolio_items
  for all to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
grant select, delete on public.portfolio_items to authenticated;
grant insert (student_id, title, file_path, mime_type, doc_hash, is_public) on public.portfolio_items to authenticated;
grant update (title, is_public) on public.portfolio_items to authenticated;

-- ===== verification_requests =====
create policy "vreq: inst admin read" on public.verification_requests
  for select to authenticated using (public.is_inst_admin(institution_id));
create policy "vreq: staff read" on public.verification_requests
  for select to authenticated using (public.is_platform_staff());
grant select on public.verification_requests to authenticated;

-- ===== staff-only logs =====
create policy "login_events: staff read" on public.login_events
  for select to authenticated using (public.is_platform_staff());
create policy "audit: staff read" on public.audit_logs
  for select to authenticated using (public.is_platform_staff());
create policy "chain_txs: staff read" on public.chain_txs
  for select to authenticated using (public.is_platform_staff());
grant select on public.login_events, public.audit_logs, public.chain_txs to authenticated;

-- wallets, system_wallet_state, rate_limits: no policies, no grants = service role only.

-- ===== service-role functions (PROJECT_PLAN §15.4) =====
create function public.reserve_nonce() returns bigint
language sql security definer set search_path = '' as $$
  update public.system_wallet_state set next_nonce = next_nonce + 1 where id = 1
  returning next_nonce - 1;
$$;

create function public.check_rate_limit(p_key text, p_limit int, p_window interval)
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

-- Without this, anyone could call these through PostgREST RPC.
revoke execute on function public.reserve_nonce() from public, anon, authenticated;
revoke execute on function public.check_rate_limit(text, int, interval) from public, anon, authenticated;
grant execute on function public.reserve_nonce() to service_role;
grant execute on function public.check_rate_limit(text, int, interval) to service_role;
