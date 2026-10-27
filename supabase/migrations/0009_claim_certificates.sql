-- 0009_claim_certificates.sql — claim flow for recipients without an account (PROJECT_PLAN §12.4, D-034)

-- 1. Recipient lookup for issue-certificate: only an account whose email is CONFIRMED.
--    profiles rows exist from signup (handle_new_user), before confirmation; matching those would let anyone pre-register
--    a recipient's address and have certificates bound to an account the real owner never controlled.
create or replace function public.confirmed_profile_id(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  -- ambiguity (2+ rows) yields null, like the earlier profiles lookup
  select case when count(*) = 1 then min(u.id::text)::uuid end
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(btrim(p_email)) and u.email_confirmed_at is not null and p.deleted_at is null
$$;
revoke execute on function public.confirmed_profile_id(text) from public, anon, authenticated;
grant execute on function public.confirmed_profile_id(text) to service_role;

-- 2. Claim: when an account's email becomes confirmed, bind every certificate issued to that address that has no owner yet.
--    unclaimed -> verified; revoked/pending/failed keep their status (pending/failed become verified when issuing finishes,
--    because issue/reconcile derive the status from student_id). The on-chain studentIdHash is not updated (D-020).
--    One in-app notification per account (not per certificate); email is not sent: the recipient got one when issued.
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
      values (new.id, 'cert_issued', 'มีใบรับรองที่ออกให้คุณไว้แล้ว', n || ' ใบ เพิ่มเข้าแฟ้มสะสมผลงานแล้ว', '/me/documents');
    insert into public.audit_logs (actor_id, action, target_type, target_id, meta)
      values (new.id, 'certificate.claim', 'profile', new.id::text, jsonb_build_object('count', n));
  end if;
  return new;
end $$;
revoke execute on function public.claim_certificates() from public, anon, authenticated;

-- Name sorts after on_auth_user_created, so on insert (auto-confirmed accounts) the profile row already exists.
create trigger on_auth_user_created_claim
  after insert or update of email_confirmed_at, email on auth.users
  for each row execute function public.claim_certificates();

-- 3. A certificate that has an owner is never "unclaimed" (covers a claim that lands while issuing is still in flight).
create or replace function public.cert_owner_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.student_id is not null and new.status = 'unclaimed' then new.status := 'verified'; end if;
  return new;
end $$;
revoke execute on function public.cert_owner_status() from public, anon, authenticated;

create trigger cert_owner_status
  before insert or update of status, student_id on public.certificates
  for each row execute function public.cert_owner_status();

-- 4. The claim looks up unowned certificates by address on every confirmation.
create index certificates_unclaimed_email_idx on public.certificates (lower(student_email)) where student_id is null;
