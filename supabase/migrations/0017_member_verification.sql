-- D-039 (book figs 45–48): staff also verify members. A rejected request leaves the queue (verification_rejected_at)
-- until the member changes nothing else — staff can still verify them later from รายชื่อสมาชิก. Service-role writes only.
alter table public.profiles add column if not exists verification_rejected_at timestamptz;
create index if not exists profiles_verify_queue_idx on public.profiles (created_at desc)
  where verified_at is null and verification_rejected_at is null and deleted_at is null;
