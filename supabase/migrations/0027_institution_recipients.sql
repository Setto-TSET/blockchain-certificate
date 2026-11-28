-- D-059: งานออกเกียรติบัตรหลายใบ picks recipients from the institution's people. Issuers (not only owner/admin) need
-- each active member's name and email to issue to them; institution_members/profiles RLS only lets owner/admin read those.
-- Security definer, restricted to people who can issue for this institution; deleted accounts are left out.
create or replace function public.institution_recipients(inst uuid)
returns table (user_id uuid, name text, email text, avatar_url text, member_role public.member_role, verified boolean)
language sql stable security definer set search_path = public as $$
  select p.id,
         trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
         p.email,
         p.avatar_url,
         m.member_role,
         p.verified_at is not null
    from public.institution_members m
    join public.profiles p on p.id = m.user_id
   where m.institution_id = inst and m.status = 'active'
     and p.deleted_at is null and p.is_active
     and coalesce(public.my_member_role(inst) in ('owner', 'admin', 'issuer'), false)
   order by 2, 3;
$$;

revoke all on function public.institution_recipients(uuid) from public, anon;
grant execute on function public.institution_recipients(uuid) to authenticated;
