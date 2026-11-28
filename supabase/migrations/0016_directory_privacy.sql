-- D-042 (book fig 26): the home/search cards respect per-field privacy — a hidden name or education is neither shown nor searchable.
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
