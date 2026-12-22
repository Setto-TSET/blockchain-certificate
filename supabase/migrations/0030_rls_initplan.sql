-- 0030: same access rules, cheaper to check. A bare auth.uid() or is_platform_staff() in a policy runs once per row
-- (and since 0028 is_platform_staff() also parses the token each time). Wrapped in (select ...) Postgres runs it once
-- per query. Nobody gains or loses access: ALTER POLICY keeps each policy's name, command and roles.
-- Left as they are: is_inst_admin(col) / my_member_role(col) take the row's institution, so wrapping changes nothing;
-- the insert check on institution_members sees one row; storage.objects belongs to Supabase.

-- The signed-in person's own rows
alter policy "issuer read own issued" on public.certificates using (issued_by = (select auth.uid()));
alter policy "student read own" on public.certificates using (student_id = (select auth.uid()));
alter policy "self read" on public.institution_members using (user_id = (select auth.uid()));
alter policy "job items read" on public.issue_job_items using (exists (select 1 from public.issue_jobs j
                 where j.id = job_id and (j.created_by = (select auth.uid()) or public.is_inst_admin(j.institution_id))));
alter policy "issuer read own job" on public.issue_jobs using (created_by = (select auth.uid()) or public.is_inst_admin(institution_id));
alter policy "own read" on public.notifications using (user_id = (select auth.uid()));
alter policy "own mark read" on public.notifications using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "own read" on public.portfolio_items using (student_id = (select auth.uid()) and deleted_at is null);
alter policy "own update" on public.portfolio_items using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
alter policy "own delete" on public.portfolio_items using (student_id = (select auth.uid()));
alter policy "own read" on public.profiles using (id = (select auth.uid()));
alter policy "own update" on public.profiles using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy "owner read" on public.share_links using (owner_id = (select auth.uid()));

-- Platform staff
alter policy "staff read" on public.audit_logs using ((select public.is_platform_staff()));
alter policy "staff read" on public.certificates using ((select public.is_platform_staff()));
alter policy "staff read" on public.chain_txs using ((select public.is_platform_staff()));
alter policy "staff read" on public.institution_docs using ((select public.is_platform_staff()));
alter policy "staff read" on public.institution_members using ((select public.is_platform_staff()));
alter policy "staff read" on public.institutions using ((select public.is_platform_staff()));
alter policy "staff read" on public.profiles using ((select public.is_platform_staff()));
alter policy "staff read" on public.system_config using ((select public.is_platform_staff()));
alter policy "staff read" on public.verification_requests using ((select public.is_platform_staff()));
alter policy "staff read" on public.login_events
  using ((select public.is_platform_staff())
         and ((select public.my_role()) = 'super_admin'
              or not exists (select 1 from public.profiles p where p.id = login_events.user_id and p.role = 'super_admin')));
