-- 0012_share_links.sql — per-item share links for portfolio files (D-038). Works even when the portfolio is private:
-- whoever holds the token sees that one file until it expires or the owner revokes it. Writes only through apps/api.
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[A-Za-z0-9]{22}$'),
  item_id uuid not null references public.portfolio_items(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz,
  revoked_at timestamptz,
  view_count int not null default 0,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index share_links_item_idx on public.share_links (item_id);

alter table public.share_links enable row level security;
-- Owners list their own links (token included: it is theirs to copy). No client writes.
create policy "owner read" on public.share_links for select using (owner_id = auth.uid());
grant select on public.share_links to authenticated;
