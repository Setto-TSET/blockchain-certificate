-- D-083: checks and deletions reach the super admin's log; nobody else reads them, and an owner's own delete is recorded.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000033a1', 'super33@test.local', '{"role":"learner","first_name":"Super"}'),
  ('00000000-0000-0000-0000-0000000033a3', 'user33@test.local', '{"role":"learner","first_name":"User33"}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000033a1';
insert into public.portfolio_items (id, student_id, title, file_url, mime_type, deleted_at) values
  ('33000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000033a3', 'private title', 'x/a.png', 'image/png', null),
  ('33000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000033a3', 'private title', 'x/b.png', 'image/png', now());
insert into public.verification_events (method, status) values ('code', 'unverified');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a3","role":"authenticated","amr":[{"method":"otp"}]}';
delete from public.portfolio_items where id = '33000000-0000-0000-0000-000000000001';
select throws_ok('select * from public.verification_events', '42501', null, 'users cannot read the checks');
reset role;
select is((select actor_id::text || ' ' || (meta ->> 'mime') from public.audit_logs where action = 'delete.portfolio_items' and target_id = '33000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000033a3 image/png', 'an owner deleting their file is recorded with who did it');
select is((select count(*)::int from public.audit_logs where action like 'delete.%' and meta::text like '%private title%'), 0, 'without the file name');

set local request.jwt.claims to '{"role":"service_role"}';
delete from public.portfolio_items where id = '33000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.audit_logs where target_id = '33000000-0000-0000-0000-000000000002'), 0, 'the trash cleanup is not recorded twice');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select who || ' / ' || target from public.super_admin_log('deletion') where action = 'delete.portfolio_items' and who = 'User33'), 'User33 / ผลงานของ User33', 'the deletion list says who and whose file');
select ok((select count(*) from public.super_admin_log('verify') where action = 'verify.code' and status = 'unverified') >= 1, 'checks have their own list');
select ok((select count(*) from public.super_admin_log() where source = 'verify') >= 1, 'and are part of the whole log');
reset role;

select * from finish();
rollback;
