-- 0007_public_search.sql — home-page search over public profiles and approved institutions (W4 D1, Q3)
-- Runs as definer because anon has no read access to profiles. The result is an allow-list:
-- no email, address, owner_id or wallet_address ever leaves this function (spec §5 W3–W4 public).
-- `link_only` and `private` profiles are never listed; they open only through /p/:slug (apps/api public-portfolio).

create or replace function public.search_public(q text)
returns table (kind text, title text, subtitle text, slug text, institution_id uuid)
language sql stable security definer set search_path = '' as $$
  with term as (
    -- match literally: escape LIKE wildcards; require at least 2 characters after trimming
    select '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
    where char_length(btrim(coalesce(q, ''))) >= 2
  ),
  people as (
    -- same expression as profiles_name_trgm (0002) so the trigram index is used
    select 'person'::text as kind,
           btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) as title,
           coalesce(p.university, p.position) as subtitle,
           p.share_slug as slug,
           null::uuid as institution_id
    from public.profiles p, term t
    where (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike t.pattern
      and p.visibility = 'public'
      and p.share_slug is not null
      and p.deleted_at is null
      and p.is_active
    order by title
    limit 10
  ),
  insts as (
    select 'institution'::text, i.name, null::text, null::text, i.id
    from public.institutions i, term t
    where i.name ilike t.pattern and i.status = 'approved'
    order by i.name
    limit 10
  )
  select * from people
  union all
  select * from insts
$$;

revoke execute on function public.search_public(text) from public;
grant execute on function public.search_public(text) to anon, authenticated;
