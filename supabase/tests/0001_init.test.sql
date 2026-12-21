begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ===== fixtures (run as postgres) =====
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '{"role":"learner","first_name":"A"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local', '{"role":"educator","first_name":"B"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'c@test.local', '{"role":"super_admin","first_name":"C"}'),
  ('00000000-0000-0000-0000-0000000000d4', 'd@test.local', '{"role":"educator","first_name":"D"}'),
  ('00000000-0000-0000-0000-0000000000e5', 'e@test.local', '{"first_name":"E"}');
update public.profiles set role = 'platform_admin' where id = '00000000-0000-0000-0000-0000000000e5';

insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'Inst One', 'Bangkok', 'approved'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d4', 'Inst Two', 'Bangkok', 'pending');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'owner', 'active'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 'member', 'active');
insert into public.audit_logs (action, target_type, target_id) values
  ('approve', 'institution', '10000000-0000-0000-0000-000000000001'),
  ('issue', 'certificate', 'not-a-uuid');

-- ===== signup trigger =====
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'learner', 'signup as learner');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'), 'educator', 'signup as educator');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), 'learner', 'super_admin in signup metadata is ignored');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'a@test.local', 'email copied from auth.users');

-- ===== learner A =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.profiles), 1, 'A sees only own profile');
select lives_ok($$update public.profiles set first_name = 'AA' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'A edits own name');
select is((select first_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'AA', 'name saved');
select throws_ok($$update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change own role');
select throws_ok($$update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change is_active');
select throws_ok($$update public.profiles set last_seen_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot change last_seen_at');
select throws_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'A cannot delete profile');
select throws_ok($$select * from public.wallets$$, '42501', null, 'A cannot read wallets');
select throws_ok($$insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash) values ('x', '10000000-0000-0000-0000-000000000001', 'x', 'x')$$, '42501', null, 'A cannot insert certificates');
select throws_ok($$insert into public.notifications (user_id, type, title) values ('00000000-0000-0000-0000-0000000000a1', 'cert_issued', 'x')$$, '42501', null, 'A cannot insert notifications');
select is((select count(*)::int from public.institutions where status <> 'approved'), 0, 'A sees no unapproved institutions');
select is((select count(*)::int from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 1, 'A sees the approved fixture institution');
select lives_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')$$, 'A requests to join approved institution');
select throws_ok($$insert into public.institution_members (institution_id, user_id, member_role) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'owner')$$, '42501', null, 'A cannot pick own member_role');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'A cannot join pending institution');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c3')$$, '42501', null, 'A cannot enrol someone else');
select is((select count(*)::int from public.audit_logs), 0, 'A sees no audit logs');

-- ===== plain member B =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.profiles), 1, 'plain member sees only own profile');
update public.institutions set website = 'https://hacked.example' where id = '10000000-0000-0000-0000-000000000001';
select is((select website from public.institutions where id = '10000000-0000-0000-0000-000000000001'), null, 'plain member cannot edit institution');

-- ===== institution owner D =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.profiles), 3, 'owner sees own + member + pending requester profiles');
select is((select count(*)::int from public.institution_members where institution_id = '10000000-0000-0000-0000-000000000001'), 3, 'owner sees all membership rows');
select lives_ok($$update public.institutions set website = 'https://one.example' where id = '10000000-0000-0000-0000-000000000001'$$, 'owner edits institution info');
select is((select website from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 'https://one.example', 'institution info saved');
select throws_ok($$update public.institutions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002'$$, '42501', null, 'owner cannot approve own institution');
select throws_ok($$update public.institution_members set member_role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000b2'$$, '42501', null, 'member management goes through API');
select lives_ok($$select count(*) from public.audit_logs$$, 'non-uuid target_id does not break the policy');
select is((select count(*)::int from public.audit_logs), 1, 'owner sees own institution audit rows only');

-- ===== platform staff E =====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.profiles where email like '%@test.local'), 5, 'staff reads all profiles');
select is((select count(*)::int from public.audit_logs where target_id in ('10000000-0000-0000-0000-000000000001', 'not-a-uuid')), 2, 'staff reads all audit rows');
select throws_ok($$update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000e5'$$, '42501', null, 'staff cannot change roles directly');
select throws_ok($$update public.institutions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002'$$, '42501', null, 'staff approval goes through API');

-- ===== anonymous =====
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.profiles), 0, 'anon reads no profiles');
select is((select count(*)::int from public.institutions where status <> 'approved'), 0, 'anon sees no unapproved institutions');
select is((select count(*)::int from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 1, 'anon reads approved institutions');
select throws_ok($$insert into public.institution_members (institution_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'anon cannot write');
reset role;

select * from finish();
rollback;
