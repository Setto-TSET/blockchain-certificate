begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '{"role":"learner","consent_version":"v1"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'c@test.local', '{"role":"learner"}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000c3';
-- Upsert: a dev database may already hold the row (scripts/local-chain.sh); the test rolls back either way.
insert into public.system_wallet_state (id, address, next_nonce) values (1, '0xabc', 7)
  on conflict (id) do update set address = excluded.address, next_nonce = excluded.next_nonce;

select isnt((select consent_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), null, 'consent time recorded');
select is((select consent_version from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'v1', 'consent version recorded');
select is((select consent_at from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), null, 'no consent without version');
select is((select count(*)::int from storage.buckets where id in ('avatars','logos','portfolio','certificates','institution-docs','templates')), 6, 'six buckets exist');
select is((select public from storage.buckets where id = 'institution-docs'), false, 'institution-docs is private');
select is((select count(*)::int from public.system_config), 5, 'config defaults seeded');
select has_index('public', 'profiles', 'profiles_name_trgm', 'name search index');
select has_index('public', 'institutions', 'institutions_name_trgm', 'institution search index');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","amr":[{"method":"otp"}]}';
select throws_ok($$select public.reserve_nonce()$$, '42501', null, 'learner cannot reserve nonce');
select throws_ok($$select public.check_rate_limit('x', 1, interval '1 minute')$$, '42501', null, 'learner cannot touch rate limits');
select is((select count(*)::int from public.system_config), 0, 'learner cannot read config');
select lives_ok($$update public.profiles set notify_email = false where id = '00000000-0000-0000-0000-0000000000a1'$$, 'learner edits own email preference (2FA moved to the API in 0025)');
select throws_ok($$update public.profiles set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'soft delete goes through API');
select throws_ok($$update public.profiles set consent_at = null where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'consent is not client-editable');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('portfolio', '00000000-0000-0000-0000-0000000000a1/x.pdf')$$, '42501', null, 'no direct upload to storage');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.system_config), 5, 'staff reads config');
select throws_ok($$update public.system_config set value = '1' where key = 'wallet_min_eth'$$, '42501', null, 'config writes go through API');

reset role;
set local role service_role;
select is(public.reserve_nonce(), 7::bigint, 'first reserved nonce');
select is(public.reserve_nonce(), 8::bigint, 'nonce increments');
select is(public.check_rate_limit('k', 2, interval '1 minute'), true, 'call 1 allowed');
select is(public.check_rate_limit('k', 2, interval '1 minute'), true, 'call 2 allowed');
select is(public.check_rate_limit('k', 2, interval '1 minute'), false, 'call 3 blocked');
reset role;

select * from finish();
rollback;
