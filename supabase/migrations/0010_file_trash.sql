-- 0010_file_trash.sql — file library trash (D-036): soft delete for 30 days, then a cron purges for good.
-- Certificate PDFs live on IPFS (Pinata); portfolio files live in Supabase Storage. No new table.

alter table public.certificates
  add column file_deleted_at timestamptz,
  add column file_deleted_by uuid references public.profiles(id),
  add column file_purged_at timestamptz;

alter table public.portfolio_items
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.profiles(id);

create index certificates_file_trash_idx on public.certificates (file_deleted_at) where file_deleted_at is not null;
create index portfolio_items_trash_idx on public.portfolio_items (deleted_at) where deleted_at is not null;

-- Owners no longer see trashed items in their own portfolio (the API filters public views itself).
drop policy if exists "own read" on public.portfolio_items;
create policy "own read" on public.portfolio_items for select using (student_id = auth.uid() and deleted_at is null);
