-- 0009_admin_pages.sql — support for the institution/admin dashboards, members and log center (D-037).
-- No new tables: presence heartbeat, wider audit visibility for institution admins, super_admin login privacy.

-- ===== Presence: "online" on /admin/dashboard = last_seen_at within 5 minutes (PROJECT_PLAN §8) =====
-- The web app calls this on sign-in and every 2 minutes while a tab is open. It only ever touches the caller's row.
create or replace function public.touch_last_seen() returns void
language sql volatile security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '60 seconds');
$$;
revoke execute on function public.touch_last_seen() from public;
grant execute on function public.touch_last_seen() to authenticated;

-- ===== /institution/:id/audit: certificate actions of the admin's own institution =====
-- 0001 "inst admin read own" only covers target_type = 'institution' rows (member changes, approvals).
create policy "inst admin read cert audit" on public.audit_logs for select
  using (target_type = 'certificate'
         and exists (select 1 from public.certificates c
                     where c.id::text = audit_logs.target_id
                       and public.is_inst_admin(c.institution_id)));

-- ===== §12.14: login events of super_admins are visible to super_admins only =====
drop policy if exists "staff read" on public.login_events;
create policy "staff read" on public.login_events for select
  using (public.is_platform_staff()
         and (public.my_role() = 'super_admin'
              or not exists (select 1 from public.profiles p
                             where p.id = login_events.user_id and p.role = 'super_admin')));
