insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('certificates', 'certificates', true,  10485760, array['application/pdf']),
  ('portfolio',    'portfolio',    false, 10485760, array['application/pdf','image/png','image/jpeg']),
  ('avatars',      'avatars',      true,  2097152,  array['image/png','image/jpeg']);

-- portfolio: private; owner reads/writes only "<uid>/..." (public views get signed URLs from an Edge Function in M3)
create policy "portfolio: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portfolio: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portfolio: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- avatars: public read via public URL; owner writes own folder
-- SELECT policy is required for UPDATE/DELETE row matching
create policy "avatars: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- certificates: no client policies — written by issue-certificate with the service role.
