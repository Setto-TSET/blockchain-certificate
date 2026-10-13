begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{}');

select is((select public from storage.buckets where id = 'portfolio'), false, 'portfolio bucket is private');
select is((select file_size_limit from storage.buckets where id = 'portfolio'), 10485760::bigint, 'portfolio limit 10 MB');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('portfolio', 'aaaaaaaa-0000-0000-0000-000000000001/a.pdf') $$,
  'owner can upload into own portfolio folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('portfolio', 'bbbbbbbb-0000-0000-0000-000000000002/a.pdf') $$,
  '42501', null, 'cannot upload into another user folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('certificates', 'fake.pdf') $$,
  '42501', null, 'client cannot upload certificates');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/me.png') $$,
  'owner can upload own avatar');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000002/me.png') $$,
  '42501', null, 'cannot upload avatar into another user folder');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'owner can read own avatar');
set local storage.allow_delete_query = 'true';
create temp table del_count as
  with d as (delete from storage.objects where bucket_id = 'avatars' and name = 'aaaaaaaa-0000-0000-0000-000000000001/me.png' returning 1)
  select count(*)::int as n from d;
grant select on del_count to authenticated;
select is((select n from del_count), 1, 'owner can delete own avatar');

select * from finish();
rollback;
