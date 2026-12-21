-- 0029: ลายเซ็นผู้ลงนาม (D-071) — one signature image per institution, tied to the saved default signer name.
-- Private bucket: a bare signature must never be downloadable by URL. Only apps/api (service role) reads it, to draw it
-- on a certificate; writes go through the upload-image route after a byte scan (PNG only, background already removed
-- in the browser).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 524288, array['image/png'])
on conflict (id) do update set public = false, file_size_limit = 524288, allowed_mime_types = array['image/png'];

-- Path inside the bucket: <institution uuid>/<random uuid>.png. Never a URL, never a client-chosen name.
alter table public.institutions
  add column if not exists default_signature_path text
    check (default_signature_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.png$');

-- Write path: upload-image (kind institution_signature) and institution-settings (clears it when the signer name changes),
-- both service role. Same pattern as 0024: authenticated members read it through the row policies (the UI shows whether
-- a signature is set), nobody writes it from the client, anon never sees it.
revoke update (default_signature_path) on public.institutions from authenticated;
revoke select (default_signature_path) on public.institutions from anon;
