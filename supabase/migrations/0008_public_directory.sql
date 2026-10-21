-- 0008_public_directory.sql — public home directory (ported from PR #15, D-031)

-- 1. Spec §5 (W3–W4 public): anonymous visitors see only the public columns of approved institutions;
--    owner_id and wallet_address are no longer readable. Row filter stays the "public read approved" policy (0001).
revoke select on public.institutions from anon;
grant select (id, name, address, contact_email, website, logo_url, status, approved_at, created_at) on public.institutions to anon;

-- 2. People who chose "เปิดให้ทุกคน", searchable by name or school. Blank query = most recently updated (home page).
--    Display fields only; never email, address or ids. Counts certificates that are on chain, not hidden and not expired.
--    Replaces search_public (0007): one search for people; institutions are read from the table under (1).
create or replace function public.search_public_profiles(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by r.updated_at desc), '[]'::jsonb)
  from (
    select p.share_slug as slug, p.first_name, p.last_name, p.education_level, p.university, p.position, p.updated_at,
      (select count(*) from public.certificates c
        where c.student_id = p.id and c.status = 'verified' and c.visibility
          and (c.expires_at is null or c.expires_at > now()))::int as cert_count
    from public.profiles p
    where p.visibility = 'public' and p.is_active and p.deleted_at is null and p.share_slug is not null
      -- strpos matches literally: % and _ are plain characters here
      and (coalesce(btrim(p_query), '') = ''
           or strpos(lower(concat_ws(' ', p.first_name, p.last_name, p.university)), lower(btrim(p_query))) > 0)
    order by p.updated_at desc
    limit 24
  ) r
$$;

revoke execute on function public.search_public_profiles(text) from public;
grant execute on function public.search_public_profiles(text) to anon, authenticated;

drop function public.search_public(text);
