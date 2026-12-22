-- D-082: the super admin sees every log of the site in one place (/admin/logs), including tables staff cannot read directly.
-- One read-only function instead of wider RLS: it returns chosen columns only. A share link's token never leaves the
-- database here (whoever holds it can open the file), nor do notification bodies or titles of people's private files.
create or replace function public.super_admin_log(p_source text default 'all', p_since timestamptz default null)
returns table (id text, at timestamptz, source text, who text, action text, target text, status text, meta jsonb)
language sql stable security definer set search_path = '' as $$
  with people as (
    select p.id, coalesce(nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), p.email) as name
      from public.profiles p
  ), rows as (
    select 'audit-' || a.id as id, a.created_at as at, 'audit' as source, w.name as who, a.action,
           coalesce(c.activity_name, i.name, t.name) as target, null::text as status,
           jsonb_strip_nulls(jsonb_build_object('reason', coalesce(a.meta ->> 'reason', a.meta ->> 'note'), 'system', a.actor_id is null)) as meta
      from public.audit_logs a
      left join people w on w.id = a.actor_id
      left join public.certificates c on a.target_type = 'certificate' and c.id::text = a.target_id
      left join public.institutions i on a.target_type = 'institution' and i.id::text = a.target_id
      left join people t on a.target_type = 'user' and t.id::text = a.target_id
    union all
    select 'login-' || l.id, l.created_at, 'login', l.email, 'login', null,
           case when l.success then 'success' else 'failed' end, jsonb_build_object('ip', host(l.ip), 'device', l.user_agent)
      from public.login_events l
    union all
    select 'chain-' || x.id, x.created_at, 'chain', null, x.kind, coalesce(c.activity_name, i.name), x.status::text,
           jsonb_build_object('tx_hash', x.tx_hash, 'error', x.error)
      from public.chain_txs x
      left join public.certificates c on c.id = x.ref_id
      left join public.institutions i on i.id = x.ref_id
    union all
    select 'notification-' || n.id, n.created_at, 'notification', w.name, n.title, null,
           case when n.email_sent then 'email_sent' else 'in_app' end, jsonb_build_object('read', n.is_read)
      from public.notifications n left join people w on w.id = n.user_id
    union all
    select 'share-' || s.id, s.created_at, 'share', w.name, case when s.item_id is null then 'share.create_bundle' else 'share.create' end, null,
           case when s.revoked_at is not null then 'revoked' when s.expires_at <= now() then 'expired' else 'active' end,
           jsonb_build_object('views', s.view_count, 'last_viewed_at', s.last_viewed_at, 'expires_at', s.expires_at)
      from public.share_links s left join people w on w.id = s.owner_id
    union all
    select 'upload-' || f.id, f.created_at, 'upload', w.name, 'upload', null,
           case when f.deleted_at is not null then 'trashed' else f.review_status end, jsonb_build_object('mime', f.mime_type, 'bytes', f.size_bytes)
      from public.portfolio_items f left join people w on w.id = f.student_id
    union all
    select 'request-' || r.id, r.created_at, 'request', w.name, 'request', i.name, r.status::text,
           jsonb_build_object('reason', r.reject_reason, 'reviewed_at', r.reviewed_at)
      from public.verification_requests r
      left join public.institutions i on i.id = r.institution_id
      left join people w on w.id = i.owner_id
    union all
    select 'job-' || j.id, j.created_at, 'job', w.name, 'job', i.name, j.status::text,
           jsonb_build_object('total', j.total, 'done', j.done, 'failed', j.failed)
      from public.issue_jobs j
      left join public.institutions i on i.id = j.institution_id
      left join people w on w.id = j.created_by
  )
  select r.id, r.at, r.source, r.who, r.action, r.target, r.status, r.meta
    from rows r
   where coalesce((select public.my_role()) = 'super_admin', false) and (select public.otp_ok())
     -- "all" leaves share links to their audit rows (share.create / share.revoke), so each event shows once.
     and case when p_source = 'all' then r.source <> 'share' else r.source = p_source end
     and (p_since is null or r.at >= p_since)
   order by r.at desc nulls last
   limit 1000
$$;
revoke all on function public.super_admin_log(text, timestamptz) from public, anon;
grant execute on function public.super_admin_log(text, timestamptz) to authenticated;
