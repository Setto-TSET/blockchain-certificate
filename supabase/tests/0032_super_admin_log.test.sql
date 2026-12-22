-- D-082: only a super admin with the code step reads the whole log, and share tokens never come out.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000032a1', 'super32@test.local', '{"role":"learner","first_name":"Super"}'),
  ('00000000-0000-0000-0000-0000000032a2', 'staff32@test.local', '{"role":"learner","first_name":"Staff"}'),
  ('00000000-0000-0000-0000-0000000032a3', 'user32@test.local', '{"role":"learner","first_name":"User"}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000032a1';
update public.profiles set role = 'platform_admin' where id = '00000000-0000-0000-0000-0000000032a2';
insert into public.portfolio_items (id, student_id, title, file_url) values
  ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000032a3', 'private title', 'x/a.png');
insert into public.share_links (token, item_id, owner_id) values
  ('Tok32Tok32Tok32Tok32AB', '32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000032a3');
insert into public.login_events (email, success, ip) values ('user32@test.local', false, '10.0.0.1');
insert into public.audit_logs (actor_id, action, target_type, target_id) values
  ('00000000-0000-0000-0000-0000000032a3', 'share.create', 'portfolio_item', '32000000-0000-0000-0000-000000000001');
insert into public.notifications (user_id, type, title) values ('00000000-0000-0000-0000-0000000032a3', 'cert_issued', 'note 32');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(distinct source)::int from public.super_admin_log() where who in ('User', 'user32@test.local')), 4, 'audit, login, notification and upload in one list');
select is((select count(*)::int from public.super_admin_log('share') where who = 'User' and status = 'active'), 1, 'share links have their own list');
select is((select count(*)::int from public.super_admin_log('share') l where l::text like '%Tok32%'), 0, 'without the token');
select is((select count(*)::int from public.super_admin_log() l where l::text like '%private title%'), 0, 'nor titles of private files');
select is((select count(*)::int from public.super_admin_log('all', now() + interval '1 day')), 0, 'the date filter applies');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a1","role":"authenticated","amr":[{"method":"password"}]}';
select is((select count(*)::int from public.super_admin_log()), 0, 'nothing before the emailed code');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a2","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.super_admin_log()), 0, 'nothing for a platform admin');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a3","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.super_admin_log()), 0, 'nothing for a user');
reset role;
select ok(not has_function_privilege('anon', 'public.super_admin_log(text, timestamptz)', 'execute'), 'anon cannot call it');

select * from finish();
rollback;
