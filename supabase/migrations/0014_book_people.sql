-- D-039: the thesis book's people screens.
-- (1) Institution home (book fig 15): the students tied to an institution — active members and certificate recipients —
--     with their verification mark and documents. Institution staff only (owner/admin/issuer); security definer so issuers
--     see the institution's documents of each student, not only the ones they issued.
-- (2) Student privacy per field (book fig 26) + phone number (fig 26 lists เบอร์โทรศัพท์).
-- (3) Staff verify members as well as institutions (book figs 45–48): profiles.verified_at.

alter table public.profiles
  add column if not exists phone text check (char_length(phone) <= 20),
  add column if not exists privacy jsonb not null default '{"name": true, "address": false, "phone": false, "education": true}'::jsonb,
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references public.profiles(id);

-- The owner edits phone and privacy like the other profile fields; verified_* is written by the API (service role) only.
grant update (phone, privacy) on public.profiles to authenticated;

create or replace function public.institution_people(inst uuid)
returns table (user_id uuid, name text, avatar_url text, university text, verified boolean, docs jsonb)
language sql stable security definer set search_path = public as $$
  with people as (
    select m.user_id from public.institution_members m
      where m.institution_id = inst and m.status = 'active' and m.member_role = 'member'
    union
    select c.student_id from public.certificates c
      where c.institution_id = inst and c.student_id is not null and c.status in ('verified', 'unclaimed', 'revoked')
  )
  select p.id,
         trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
         p.avatar_url,
         p.university,
         p.verified_at is not null,
         coalesce((
           select jsonb_agg(jsonb_build_object('id', c.id, 'activity_name', c.activity_name, 'status', c.status,
                                               'ipfs_cid', c.ipfs_cid, 'mime_type', c.mime_type) order by c.created_at desc)
             from public.certificates c
            where c.institution_id = inst and c.student_id = p.id and c.status in ('verified', 'unclaimed', 'revoked')
         ), '[]'::jsonb)
    from people x
    join public.profiles p on p.id = x.user_id
   where coalesce(public.my_member_role(inst) in ('owner', 'admin', 'issuer'), false)
     and p.deleted_at is null
   order by 2;
$$;

revoke all on function public.institution_people(uuid) from public, anon;
grant execute on function public.institution_people(uuid) to authenticated;
