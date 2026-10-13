begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- A, B = learners; C = owner of institution X (approved); Y = pending institution
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"learner"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"learner"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@test.local', '{"role":"institution_admin"}');

insert into public.institutions (id, owner_id, name, address, status) values
  ('99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'X', 'Tak', 'approved'),
  ('99999999-0000-0000-0000-00000000000b', 'cccccccc-0000-0000-0000-000000000003', 'Y', 'Tak', 'pending');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('99999999-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-000000000003', 'owner', 'active'),
  ('99999999-0000-0000-0000-00000000000b', 'cccccccc-0000-0000-0000-000000000003', 'owner', 'active');
insert into public.certificates (cert_uid, institution_id, issued_by, student_id, activity_name, doc_hash, status) values
  ('0x01', '99999999-0000-0000-0000-00000000000a', null, 'aaaaaaaa-0000-0000-0000-000000000001', 'A1', repeat('1', 64), 'verified'),
  ('0x02', '99999999-0000-0000-0000-00000000000a', null, 'bbbbbbbb-0000-0000-0000-000000000002', 'B1', repeat('2', 64), 'verified');

select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'every public table has RLS enabled');
select throws_ok(
  $$ insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash)
     values ('0x03', '99999999-0000-0000-0000-00000000000a', 'dup', repeat('1', 64)) $$,
  '23505', null, 'duplicate doc_hash is rejected');

-- as learner A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.certificates), 1, 'learner sees only own certificate');
select throws_ok(
  $$ insert into public.certificates (cert_uid, institution_id, activity_name, doc_hash)
     values ('0x04', '99999999-0000-0000-0000-00000000000a', 'fake', repeat('4', 64)) $$,
  '42501', null, 'learner cannot insert a certificate');
select is((select count(*)::int from public.login_events), 0, 'learner sees no login_events (staff-only RLS)');
select throws_ok($$ select * from public.wallets $$, '42501', null, 'learner cannot read wallets');
select throws_ok($$ select public.reserve_nonce() $$, '42501', null, 'learner cannot reserve a nonce');
select throws_ok($$ select public.check_rate_limit('x', 1, '1 minute') $$, '42501', null, 'learner cannot touch rate limits');
select lives_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path)
     values ('aaaaaaaa-0000-0000-0000-000000000001', 'mine', 'aaaaaaaa-0000-0000-0000-000000000001/x.pdf') $$,
  'learner can add own portfolio item');
select throws_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path)
     values ('bbbbbbbb-0000-0000-0000-000000000002', 'theirs', 'bbbbbbbb-0000-0000-0000-000000000002/x.pdf') $$,
  '42501', null, 'learner cannot add portfolio item for someone else');
select throws_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path)
     values ('aaaaaaaa-0000-0000-0000-000000000001', 'sneaky', 'bbbbbbbb-0000-0000-0000-000000000002/secret.pdf') $$,
  '23514', null, 'portfolio file_path must live in own folder');
select throws_ok(
  $$ insert into public.portfolio_items (student_id, title, file_path, created_at)
     values ('aaaaaaaa-0000-0000-0000-000000000001', 'x', 'aaaaaaaa-0000-0000-0000-000000000001/y.pdf', now()) $$,
  '42501', null, 'learner cannot set non-granted portfolio columns');
select is(public.can_issue('99999999-0000-0000-0000-00000000000a'), false, 'learner cannot issue for X');

-- as institution owner C
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.certificates), 2, 'inst admin sees all certificates of own institution');
select is(public.can_issue('99999999-0000-0000-0000-00000000000a'), true, 'owner can issue for X');
select lives_ok($$ update public.institutions set website = 'https://x.ac.th' where id = '99999999-0000-0000-0000-00000000000a' $$,
  'inst admin can update public info');
select is((select website from public.institutions where id = '99999999-0000-0000-0000-00000000000a'),
  'https://x.ac.th', 'inst admin update actually persisted');
select throws_ok($$ update public.institutions set name = 'Impersonated' where id = '99999999-0000-0000-0000-00000000000a' $$,
  '42501', null, 'inst admin cannot rename an approved institution');
select is(public.can_issue('99999999-0000-0000-0000-00000000000b'), false, 'owner of pending institution cannot issue');
select throws_ok($$ update public.institutions set status = 'approved' where id = '99999999-0000-0000-0000-00000000000b' $$,
  '42501', null, 'inst admin cannot self-approve');

-- as anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.institutions), 1, 'anon sees only approved institutions');
select throws_ok($$ select * from public.certificates $$, '42501', null, 'anon cannot read certificates table directly');

select * from finish();
rollback;
