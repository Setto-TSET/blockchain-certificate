begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000025a1', 'set1@test.local', '{"role":"learner"}');

select is(has_column_privilege('authenticated', 'public.profiles', 'two_factor_enabled', 'UPDATE'), false, '2FA flag is not client-writable');
select is(has_column_privilege('authenticated', 'public.profiles', 'notify_email', 'UPDATE'), true, 'email preference stays client-writable');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000025a1","role":"authenticated","amr":[{"method":"otp"}]}';
select throws_ok($$update public.profiles set two_factor_enabled = false where id = '00000000-0000-0000-0000-0000000025a1'$$, '42501', null, '2FA toggle goes through the API');
select lives_ok($$update public.profiles set notify_email = false where id = '00000000-0000-0000-0000-0000000025a1'$$, 'owner turns email off');
select is((select notify_email from public.profiles where id = '00000000-0000-0000-0000-0000000025a1'), false, 'email preference saved');
reset role;

select * from finish();
rollback;
