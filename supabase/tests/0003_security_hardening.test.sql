begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d4', 'd@test.local', '{"role":"educator"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'Inst One', 'Bangkok', 'approved'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d4', 'Inst Two', 'Bangkok', 'pending');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 'owner', 'active'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d4', 'owner', 'active');

-- ===== default privileges for future objects (as postgres) =====
create table public.tmp_probe (id int);
create sequence public.tmp_probe_seq;
create function public.tmp_probe_fn() returns int language sql as 'select 1';
select is(has_table_privilege('anon', 'public.tmp_probe', 'select'), false, 'new table: anon has no select');
select is(has_table_privilege('authenticated', 'public.tmp_probe', 'select'), false, 'new table: authenticated has no select');
select is(has_sequence_privilege('anon', 'public.tmp_probe_seq', 'usage'), false, 'new sequence: anon has no usage');
select is(has_function_privilege('anon', 'public.tmp_probe_fn()', 'execute'), false, 'new function: anon cannot execute');
select is(has_function_privilege('authenticated', 'public.tmp_probe_fn()', 'execute'), false, 'new function: authenticated cannot execute');
select is(has_function_privilege('authenticated', 'public.is_inst_admin(uuid)', 'execute'), true, 'is_inst_admin still callable');
select is(has_function_privilege('authenticated', 'public.can_issue(uuid)', 'execute'), true, 'can_issue still callable');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","amr":[{"method":"otp"}]}';

-- ===== institution identity fields are not client-editable =====
select throws_ok($$update public.institutions set name = 'Fake Uni' where id = '10000000-0000-0000-0000-000000000001'$$, '42501', null, 'owner cannot rename approved institution');
select throws_ok($$update public.institutions set logo_url = 'x.png' where id = '10000000-0000-0000-0000-000000000001'$$, '42501', null, 'owner cannot change logo_url');
select throws_ok($$update public.institutions set address = 'Elsewhere' where id = '10000000-0000-0000-0000-000000000001'$$, '42501', null, 'owner cannot change address');
select lives_ok($$update public.institutions set website = 'https://example.org' where id = '10000000-0000-0000-0000-000000000001'$$, 'owner edits website');
select is((select website from public.institutions where id = '10000000-0000-0000-0000-000000000001'), 'https://example.org', 'website change persisted');

-- ===== can_issue requires an approved institution =====
select is(public.can_issue('10000000-0000-0000-0000-000000000001'), true, 'owner of approved institution can issue');
select is(public.can_issue('10000000-0000-0000-0000-000000000002'), false, 'owner of pending institution cannot issue');
reset role;
update public.institutions set status = 'suspended' where id = '10000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","amr":[{"method":"otp"}]}';
select is(public.can_issue('10000000-0000-0000-0000-000000000001'), false, 'owner of suspended institution cannot issue');
reset role;

select * from finish();
rollback;
