-- D-044: a document verified by platform staff is anchored like a certificate: file on IPFS, SHA-256 on chain,
-- issued by one platform issuer ("CertChain · ตรวจสอบโดยเจ้าหน้าที่ระบบ", is_platform) whose address is the system wallet.
alter table public.institutions add column if not exists is_platform boolean not null default false;
create unique index if not exists institutions_one_platform_idx on public.institutions (is_platform) where is_platform;
grant select (is_platform) on public.institutions to anon;

alter table public.portfolio_items
  add column if not exists certificate_id uuid references public.certificates(id) on delete set null;
