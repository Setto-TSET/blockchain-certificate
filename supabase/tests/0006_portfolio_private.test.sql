begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'f1@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@test.local', '{"role":"learner"}');
insert into storage.objects (bucket_id, name) values
  ('portfolio', '00000000-0000-0000-0000-0000000000f1/a.pdf'),
  ('portfolio', '00000000-0000-0000-0000-0000000000f2/b.pdf');

select is((select public from storage.buckets where id = 'portfolio'), false, 'portfolio bucket is private');
select is((select value::text from public.system_config where key = 'portfolio_quota_mb'), '50', 'quota 50 MB');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from storage.objects where bucket_id = 'portfolio'), 1, 'owner sees only own files');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('portfolio', '00000000-0000-0000-0000-0000000000f1/x.pdf')$$, '42501', null, 'no direct upload');
select throws_ok($$update public.profiles set share_slug = 'admin' where id = '00000000-0000-0000-0000-0000000000f1'$$, '23514', null, 'hand-picked slug refused');
select lives_ok($$update public.profiles set share_slug = 'abc123xyz0' where id = '00000000-0000-0000-0000-0000000000f1'$$, 'random-format slug accepted');
reset role;

-- Direct SQL deletes on storage.objects are blocked by Storage itself, so check the delete rule instead of running it.
select is((select qual from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'portfolio owner delete'),
          (select qual from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'portfolio owner read'),
          'delete rule is the same owner-folder rule as read');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'portfolio%' and cmd in ('INSERT', 'UPDATE', 'ALL')), 0, 'no insert/update policy on portfolio');

select * from finish();
rollback;
