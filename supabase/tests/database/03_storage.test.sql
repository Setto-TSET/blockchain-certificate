begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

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

select * from finish();
rollback;
