-- D-042 (book figs 17, 19): institution profile summary + Facebook link; institutions may upload their own certificate file.

alter table public.institutions
  add column if not exists description text check (char_length(description) <= 1000),
  add column if not exists facebook_url text check (facebook_url ~ '^https://' and char_length(facebook_url) <= 300);

-- Inst admins edit contact details and the new profile fields (name/address stay review-only, D-013).
grant update (contact_email, website, description, facebook_url) on public.institutions to authenticated;
grant select (description, facebook_url) on public.institutions to anon;

-- Uploaded certificate files may be images as well as PDF (scanned by apps/api before upload, §12.13).
update storage.buckets set allowed_mime_types = '{application/pdf,image/png,image/jpeg}' where id = 'certificates';
