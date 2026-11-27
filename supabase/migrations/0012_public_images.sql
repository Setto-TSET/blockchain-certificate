-- 0011_public_images.sql — profile photos and institution logos for the home cards (D-040; reverses the photo cut in D-027).
-- Public bucket: images are meant to be seen on public pages. Writes only through apps/api (service role) after a byte scan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-images', 'public-images', true, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg'];

-- Home cards need the photo of people who chose "เปิดให้ทุกคน"; photos first, then most recently updated.
create or replace function public.search_public_profiles(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by (r.avatar_url is not null) desc, r.updated_at desc), '[]'::jsonb)
  from (
    select p.share_slug as slug, p.first_name, p.last_name, p.education_level, p.university, p.position, p.avatar_url, p.skills, p.updated_at,
      (select count(*) from public.certificates c
        where c.student_id = p.id and c.status = 'verified' and c.visibility
          and (c.expires_at is null or c.expires_at > now()))::int as cert_count
    from public.profiles p
    where p.visibility = 'public' and p.is_active and p.deleted_at is null and p.share_slug is not null
      and (coalesce(btrim(p_query), '') = ''
           or strpos(lower(concat_ws(' ', p.first_name, p.last_name, p.university)), lower(btrim(p_query))) > 0)
    order by (p.avatar_url is not null) desc, p.updated_at desc
    limit 24
  ) r
$$;
revoke execute on function public.search_public_profiles(text) from public;
grant execute on function public.search_public_profiles(text) to anon, authenticated;
