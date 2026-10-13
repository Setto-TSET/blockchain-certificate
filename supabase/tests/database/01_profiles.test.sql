begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"role":"learner","first_name":"A"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{"role":"super_admin"}');

select is((select role::text from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'learner', 'signup creates a learner profile');
select is((select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'learner', 'signup cannot self-assign super_admin');
select is((select email from public.profile_private where id = '11111111-1111-1111-1111-111111111111'),
  'a@test.local', 'email is stored in profile_private');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select throws_ok(
  $$ update public.profiles set role = 'super_admin' where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'user cannot change own role');

update public.profiles set bio = 'hi' where id = '11111111-1111-1111-1111-111111111111';
select is((select bio from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'hi', 'user can update own bio');

select is((select count(*)::int from public.profile_private), 1, 'user sees only own private row');

update public.profiles set bio = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
reset role;
select is((select bio from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'user cannot update another profile');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.profiles), 0, 'anon cannot list link_only profiles');
select throws_ok($$ select email from public.profile_private $$, '42501', null, 'anon cannot read profile_private');

select * from finish();
rollback;
