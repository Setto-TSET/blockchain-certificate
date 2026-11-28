-- แม่แบบเกียรติบัตร page (extends D-050): per-institution defaults that pre-fill "ให้ระบบสร้างเกียรติบัตร".
-- The issuer can still change them per certificate; the chosen values are stored in certificates.metadata as before.

alter table public.institutions
  add column if not exists default_template text check (default_template in ('classic', 'modern', 'minimal', 'award')),
  add column if not exists default_signer_name text check (char_length(default_signer_name) <= 80),
  add column if not exists default_signer_title text check (char_length(default_signer_title) <= 80);

-- Write path: API route institution-settings only (owner/admin check + zod + audit_logs, service role).
-- authenticated keeps its column-level UPDATE grant from 0014 (contact fields) and gets nothing new here,
-- so a direct PostgREST update of these columns fails with 42501 even for an institution admin.
revoke update (default_template, default_signer_name, default_signer_title) on public.institutions from authenticated;

-- Read: authenticated reads institutions through the existing row policies (members, staff, approved rows) — the issue
-- form needs the defaults. anon has column-level SELECT only (0008, 0014, 0021) and is NOT granted these columns:
-- the public directory has no use for them, and a signer's name is personal data until it is printed on a certificate.
revoke select (default_template, default_signer_name, default_signer_title) on public.institutions from anon;
