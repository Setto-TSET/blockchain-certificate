-- D-046: platform staff review files that users upload themselves (book fig 30's "?" mark becomes ✓ or "ไม่ผ่าน").
-- Writes only through apps/api (service role); owners read the result on their own rows (RLS "own read").
alter table public.portfolio_items
  add column if not exists review_status text not null default 'pending' check (review_status in ('pending', 'verified', 'rejected')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_by_label text check (char_length(reviewed_by_label) <= 200),
  add column if not exists review_note text check (char_length(review_note) <= 500);

create index if not exists portfolio_items_review_queue_idx on public.portfolio_items (created_at desc)
  where review_status = 'pending' and deleted_at is null;
