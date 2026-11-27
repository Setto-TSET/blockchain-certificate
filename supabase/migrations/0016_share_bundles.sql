-- D-039 (book figs 31–32): one link for several documents — portfolio files and certificates picked on "ตรวจสอบเอกสาร".
-- A bundle row has item_id null and lists its documents; ownership is checked by apps/api when the link is created.
alter table public.share_links
  alter column item_id drop not null,
  add column if not exists item_ids uuid[] not null default '{}',
  add column if not exists cert_ids uuid[] not null default '{}',
  add constraint share_links_target_chk check (
    item_id is not null or (cardinality(item_ids) + cardinality(cert_ids)) between 1 and 40
  );
