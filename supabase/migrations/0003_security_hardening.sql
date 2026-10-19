-- 0003 security hardening

-- 1. Institution identity fields (name, address, logo_url) are NOT client-editable:
--    an admin could otherwise rename an approved institution and issue under a fake name.
--    Changes to them must go through an API route that resets status to 'pending' for re-review.
revoke update on public.institutions from authenticated;
grant update (contact_email, website) on public.institutions to authenticated;

-- 2. Only approved institutions may issue (pending/suspended members cannot).
create or replace function public.can_issue(inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_member_role(inst) in ('owner','admin','issuer'), false)
    and exists (select 1 from public.institutions where id = inst and status = 'approved')
$$;

-- NOTE for future migrations: new tables/functions now need explicit GRANTs (select / execute) or policies fail with 42501.
-- 3. Default-deny for future objects created by postgres.
--    Note: the PUBLIC execute default is global (not per schema); intended. Existing objects unaffected.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
