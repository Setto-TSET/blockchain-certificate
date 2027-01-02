-- 0034_notification_wording.sql: the claim notification still said ใบรับรอง; GLOSSARY uses เกียรติบัตร (D-042).
-- Same function as 0009 with one word changed. "create or replace" keeps the trigger and the revoked execute rights.
create or replace function public.claim_certificates() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if new.email_confirmed_at is null or new.email is null then return new; end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null and old.email is not distinct from new.email then return new; end if;
  if not exists (select 1 from public.profiles where id = new.id) then return new; end if;

  update public.certificates
    set student_id = new.id, claimed_at = now(),
        status = case when status = 'unclaimed' then 'verified'::public.cert_status else status end
    where student_id is null and lower(student_email) = lower(new.email);
  get diagnostics n = row_count;

  if n > 0 then
    insert into public.notifications (user_id, type, title, body, link)
      values (new.id, 'cert_issued', 'มีเกียรติบัตรที่ออกให้คุณไว้แล้ว', n || ' ใบ เพิ่มเข้าแฟ้มสะสมผลงานแล้ว', '/me/documents');
    insert into public.audit_logs (actor_id, action, target_type, target_id, meta)
      values (new.id, 'certificate.claim', 'profile', new.id::text, jsonb_build_object('count', n));
  end if;
  return new;
end $$;

update public.notifications set title = 'มีเกียรติบัตรที่ออกให้คุณไว้แล้ว' where title = 'มีใบรับรองที่ออกให้คุณไว้แล้ว';
