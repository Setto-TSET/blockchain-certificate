-- §10.1 / D-011: the emailed-code step was enforced only in apps/api (requireUser) and the SPA.
-- A password-only session (POST /api/login returns full tokens before the code step) could still read
-- staff and institution-admin data straight from PostgREST. Enforce the same rule in the database:
-- privileged authority needs an emailed-code method in the token's amr claim (same set as auth.ts / session.ts).

create or replace function public.otp_ok() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select bool_or(a ->> 'method' in ('otp', 'email/signup', 'magiclink'))
      from jsonb_array_elements(
        case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
      ) a
  ), false)
$$;
revoke all on function public.otp_ok() from public, anon;
grant execute on function public.otp_ok() to authenticated;

-- Staff authority (every "staff read" policy) needs the code step.
create or replace function public.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('platform_admin','super_admin') from public.profiles where id = auth.uid()), false)
    and public.otp_ok()
$$;

-- Owner/admin/issuer without the code step count as a plain member: they still see their institution
-- (needed before the code step), but is_inst_admin, can_issue, institution_people and
-- institution_recipients all deny until the code is entered.
create or replace function public.my_member_role(inst uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select case when m.member_role <> 'member' and not public.otp_ok() then 'member'::public.member_role
              else m.member_role end
    from public.institution_members m
   where m.institution_id = inst and m.user_id = auth.uid() and m.status = 'active'
$$;
