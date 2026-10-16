begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select has_index('public', 'login_events', 'login_events_failures_idx', 'failure lookup index exists');
-- Rows are written only by the API (service role); clients can neither read nor forge them.
select is(has_table_privilege('anon', 'public.login_events', 'insert'), false, 'anon cannot insert login_events');
select is(has_table_privilege('authenticated', 'public.login_events', 'insert'), false, 'authenticated cannot insert login_events');
select is(has_table_privilege('anon', 'public.login_events', 'select'), false, 'anon cannot read login_events');

set local role service_role;
insert into public.login_events (email, ip, success) values ('a@x.th', '1.1.1.1', false), ('a@x.th', null, false);
select is((select count(*)::int from public.login_events where email = 'a@x.th' and success = false), 2, 'service role records attempts, null ip allowed');
reset role;

select * from finish();
rollback;
