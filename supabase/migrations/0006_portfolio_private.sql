-- 0006 portfolio uploads (W3 C1, D-027)

-- 1. Portfolio files are personal: no public URLs. The web reads them with signed URLs (spec §5 "W3 อัปโหลด").
update storage.buckets set public = false where id = 'portfolio';

-- 2. Owners may read and delete objects under their own <uid>/ folder. Still no insert/update policy:
--    every upload goes through POST /api/upload-file, which scans first (§12.13).
create policy "portfolio owner read" on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "portfolio owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Size for the per-user quota; scan result column from §12.13 (MVP writes only 'clean').
alter table public.portfolio_items
  add column size_bytes bigint not null default 0 check (size_bytes >= 0),
  add column scan_status text not null default 'clean' check (scan_status in ('clean', 'rejected'));

-- 4. Share slugs are random, never hand-picked names like "admin".
alter table public.profiles add constraint share_slug_format check (share_slug ~ '^[a-z0-9]{10}$');

-- 5. Supabase free tier has 1 GB of storage in total.
update public.system_config set value = '50' where key = 'portfolio_quota_mb';
