-- 0028: a password-only session (amr = password) gets no staff or institution-admin authority through PostgREST.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000028a1', 'staff28@test.local', '{"role":"learner","first_name":"Staff"}'),
  ('00000000-0000-0000-0000-0000000028a2', 'owner28@test.local', '{"role":"educator","first_name":"Owner"}'),
  ('00000000-0000-0000-0000-0000000028a3', 'member28@test.local', '{"role":"learner","first_name":"Member"}');
update public.profiles set role = 'platform_admin' where id = '00000000-0000-0000-0000-0000000028a1';
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-0000000028a0', '00000000-0000-0000-0000-0000000028a2', 'Inst 28', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-0000000028a0', '00000000-0000-0000-0000-0000000028a2', 'owner', 'active'),
  ('10000000-0000-0000-0000-0000000028a0', '00000000-0000-0000-0000-0000000028a3', 'member', 'active');
insert into public.login_events (user_id, email, success) values
  ('00000000-0000-0000-0000-0000000028a3', 'member28@test.local', true);

set local role authenticated;

-- ===== staff, password only =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000028a1","role":"authenticated","amr":[{"method":"password"}]}';
select is(public.is_platform_staff(), false, 'password-only staff is not staff');
select is((select count(*)::int from public.profiles where id <> '00000000-0000-0000-0000-0000000028a1' and email like '%28@test.local'), 0, 'password-only staff reads no other profile');
select is((select count(*)::int from public.login_events where email = 'member28@test.local'), 0, 'password-only staff reads no login events');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000028a1'), 1, 'password-only staff still reads own profile');

-- ===== staff, emailed code =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000028a1","role":"authenticated","amr":[{"method":"password"},{"method":"otp"}]}';
select is(public.is_platform_staff(), true, 'staff with the code step is staff');
select is((select count(*)::int from public.profiles where email like '%28@test.local'), 3, 'staff with the code step reads all profiles');
select is((select count(*)::int from public.login_events where email = 'member28@test.local'), 1, 'staff with the code step reads login events');

-- ===== owner, password only =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000028a2","role":"authenticated","amr":[{"method":"password"}]}';
select is(public.my_member_role('10000000-0000-0000-0000-0000000028a0')::text, 'member', 'password-only owner counts as member');
select is(public.is_inst_admin('10000000-0000-0000-0000-0000000028a0'), false, 'password-only owner is not inst admin');
select is(public.can_issue('10000000-0000-0000-0000-0000000028a0'), false, 'password-only owner cannot issue');
select is((select count(*)::int from public.institution_recipients('10000000-0000-0000-0000-0000000028a0')), 0, 'password-only owner gets no recipients');
select is((select count(*)::int from public.institution_people('10000000-0000-0000-0000-0000000028a0')), 0, 'password-only owner gets no people');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000028a3'), 0, 'password-only owner reads no member profile');
with u as (update public.institutions set website = 'https://evil.test' where id = '10000000-0000-0000-0000-0000000028a0' returning 1)
select is((select count(*)::int from u), 0, 'password-only owner cannot edit the institution');
select is((select count(*)::int from public.institutions where id = '10000000-0000-0000-0000-0000000028a0'), 1, 'password-only owner still sees own institution');

-- ===== owner, emailed code =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000028a2","role":"authenticated","amr":[{"method":"magiclink"}]}';
select is(public.is_inst_admin('10000000-0000-0000-0000-0000000028a0'), true, 'owner with the code step is inst admin');
select is((select count(*)::int from public.institution_recipients('10000000-0000-0000-0000-0000000028a0')), 2, 'owner with the code step gets recipients');

-- ===== no amr / malformed amr =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000028a1","role":"authenticated","amr":"otp"}';
select is(public.is_platform_staff(), false, 'malformed amr is not a code step');

reset role;
select * from finish();
rollback;
