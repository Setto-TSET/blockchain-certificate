-- 0005 register-institution (PROJECT_PLAN §7): one transaction for the four writes, called only by the API (service role).
-- Parameters in alphabetical order so generated types match either way the generator orders them; callers use named args.
create or replace function public.register_institution(
  p_address text, p_contact_email text, p_name text, p_user uuid, p_website text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inst uuid;
begin
  -- Serialise registrations of the same user so two parallel requests cannot both pass the check below.
  perform 1 from public.profiles where id = p_user for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.institutions where owner_id = p_user and status in ('pending', 'approved')) then
    raise exception 'already_registered' using errcode = 'P0001';
  end if;

  insert into public.institutions (owner_id, name, address, contact_email, website)
    values (p_user, p_name, p_address, p_contact_email, p_website)
    returning id into inst;
  insert into public.institution_members (institution_id, user_id, member_role, status)
    values (inst, p_user, 'owner', 'active');
  insert into public.verification_requests (institution_id) values (inst);
  update public.profiles set role = 'institution_admin' where id = p_user and role in ('learner', 'educator');
  insert into public.notifications (user_id, type, title, body, link)
    select id, 'new_verification_request', 'คำขออนุมัติสถาบันใหม่', p_name, '/admin/requests'
    from public.profiles where role in ('platform_admin', 'super_admin') and is_active;
  return inst;
end
$$;
revoke execute on function public.register_institution(text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.register_institution(text, text, text, uuid, text) to service_role;
