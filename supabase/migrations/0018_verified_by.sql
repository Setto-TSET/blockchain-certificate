-- D-042: every verification says who gave it. Staff accounts are verified by being staff; members are verified by
-- platform staff or by an institution they belong to. verified_by_label is a snapshot written by apps/api at verification
-- time ("เจ้าหน้าที่ระบบ · ชื่อ" or the institution name) so owners and the public can read it without seeing other rows.
alter table public.profiles
  add column if not exists verified_institution_id uuid references public.institutions(id) on delete set null,
  add column if not exists verified_by_label text check (char_length(verified_by_label) <= 200);

update public.profiles
   set verified_at = coalesce(verified_at, now()),
       verified_by_label = coalesce(verified_by_label, 'บัญชีเจ้าหน้าที่ระบบ'),
       verification_rejected_at = null
 where role in ('platform_admin', 'super_admin');

-- Institution home (fig 15–16): carry who verified each student.
drop function if exists public.institution_people(uuid);
create function public.institution_people(inst uuid)
returns table (user_id uuid, name text, avatar_url text, university text, verified boolean, verified_by_label text, docs jsonb)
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
         p.verified_by_label,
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

-- Home / search cards: the verified tick.
create or replace function public.search_public_profiles(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by (r.avatar_url is not null) desc, r.updated_at desc), '[]'::jsonb)
  from (
    select p.share_slug as slug,
      case when show_name then p.first_name end as first_name,
      case when show_name then p.last_name end as last_name,
      case when show_edu then p.education_level end as education_level,
      case when show_edu then p.university end as university,
      p.position, p.avatar_url, p.skills, p.updated_at,
      p.verified_at is not null as verified,
      p.verified_by_label,
      (select count(*) from public.certificates c
        where c.student_id = p.id and c.status = 'verified' and c.visibility
          and (c.expires_at is null or c.expires_at > now()))::int as cert_count
    from public.profiles p
    cross join lateral (select coalesce((p.privacy->>'name')::boolean, true) as show_name,
                               coalesce((p.privacy->>'education')::boolean, true) as show_edu) v
    where p.visibility = 'public' and p.is_active and p.deleted_at is null and p.share_slug is not null
      and (coalesce(btrim(p_query), '') = ''
           or strpos(lower(concat_ws(' ',
                case when show_name then p.first_name end,
                case when show_name then p.last_name end,
                case when show_edu then p.university end)), lower(btrim(p_query))) > 0)
    order by (p.avatar_url is not null) desc, p.updated_at desc
    limit 24
  ) r
$$;
revoke execute on function public.search_public_profiles(text) from public;
grant execute on function public.search_public_profiles(text) to anon, authenticated;
