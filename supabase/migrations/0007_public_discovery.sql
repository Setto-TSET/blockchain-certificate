-- 0007 public discovery (W4 D1, D-030): home page search, /p/:slug, /org/:id without an account

-- 1. Anonymous visitors see only the public columns of approved institutions (spec §6 W3–W4: no owner_id / wallet_address).
--    Row filter stays the existing "public read approved" policy.
revoke select on public.institutions from anon;
grant select (id, name, address, contact_email, website, logo_url, status, approved_at, created_at) on public.institutions to anon;

-- Certificates a visitor may see (2 and 3): on chain, not hidden by the issuer, not expired.
-- 2. People who chose "public" visibility, searchable by name or school. Blank query = most recently updated.
--    Returns only display fields; never email, address, id or anything private.
create or replace function public.search_public_profiles(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by r.updated_at desc), '[]'::jsonb)
  from (
    select p.share_slug as slug, p.first_name, p.last_name, p.education_level, p.university, p.position, p.updated_at,
      (select count(*) from public.certificates c
        where c.student_id = p.id and c.status = 'verified' and c.visibility
          and (c.expires_at is null or c.expires_at > now()))::int as cert_count
    from public.profiles p
    where p.visibility = 'public' and p.is_active and p.share_slug is not null
      and (coalesce(btrim(p_query), '') = ''
           or strpos(lower(concat_ws(' ', p.first_name, p.last_name, p.university)), lower(btrim(p_query))) > 0)
    order by p.updated_at desc
    limit 24
  ) r
$$;

-- 3. One shared portfolio by slug: "public" and "link_only" open it, "private" does not (null = not found).
--    Lists titles of works marked "แสดงในแฟ้มที่แชร์" but no files (they stay private, D-027).
create or replace function public.get_public_portfolio(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'first_name', p.first_name, 'last_name', p.last_name, 'bio', p.bio, 'skills', p.skills,
    'university', p.university, 'education_level', p.education_level, 'position', p.position,
    'certificates', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'activity_name', c.activity_name, 'issued_at', c.issued_at,
                                          'institution_id', i.id, 'institution_name', i.name) order by c.issued_at desc)
      from public.certificates c join public.institutions i on i.id = c.institution_id
      where c.student_id = p.id and c.status = 'verified' and c.visibility
        and (c.expires_at is null or c.expires_at > now())), '[]'::jsonb),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object('title', w.title, 'mime_type', w.mime_type, 'created_at', w.created_at) order by w.created_at desc)
      from public.portfolio_items w
      where w.student_id = p.id and w.is_public and w.scan_status = 'clean'), '[]'::jsonb))
  from public.profiles p
  where p.share_slug = p_slug and p.visibility in ('public', 'link_only') and p.is_active
$$;

revoke execute on function public.search_public_profiles(text), public.get_public_portfolio(text) from public;
grant execute on function public.search_public_profiles(text), public.get_public_portfolio(text) to anon, authenticated;
