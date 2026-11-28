-- D-057: an institution owner is part of the institution from the day they register it, and staff approving the
-- institution vouch for its owner (D-045). The API now does this on approval; this migration fixes existing rows
-- and gives new owner memberships a joined date.

-- New owner rows (register_institution, 0005) get joined_at = now() when none is given.
create or replace function public.owner_joined_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.member_role = 'owner' and new.joined_at is null then
    new.joined_at := now();
  end if;
  return new;
end
$$;
drop trigger if exists owner_joined_at on public.institution_members;
create trigger owner_joined_at before insert on public.institution_members
  for each row execute function public.owner_joined_at();

-- Backfill: owners with no joined date take the institution's creation date.
update public.institution_members m
   set joined_at = coalesce(i.created_at, now())
  from public.institutions i
 where i.id = m.institution_id and m.member_role = 'owner' and m.joined_at is null;

-- Backfill: owners of approved institutions who were never verified are verified by the approving staff member.
update public.profiles p
   set verified_at = coalesce(i.approved_at, now()),
       verified_by = i.approved_by,
       verified_institution_id = null,
       verified_by_label = 'เจ้าหน้าที่ระบบ' || coalesce(' · ' || nullif(trim(concat_ws(' ', s.first_name, s.last_name)), ''), ''),
       verification_rejected_at = null
  from public.institutions i
  left join public.profiles s on s.id = i.approved_by
 where i.owner_id = p.id and i.status = 'approved' and coalesce(i.is_platform, false) = false
   and p.verified_at is null and p.deleted_at is null;
