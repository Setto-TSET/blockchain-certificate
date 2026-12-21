-- 0029: signer signature — private bucket, constrained path, members read it, nobody writes it from the client, anon never sees it.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ===== fixtures (run as postgres) =====
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000029a1', 'sgo@test.local', '{"role":"educator","first_name":"Owner"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000029', '00000000-0000-0000-0000-0000000029a1', 'Inst S', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-000000000029', '00000000-0000-0000-0000-0000000029a1', 'owner', 'active');

-- ===== bucket =====
select is((select public from storage.buckets where id = 'signatures'), false, 'signatures bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'signatures'), array['image/png'], 'signatures bucket takes PNG only');
select is((select file_size_limit from storage.buckets where id = 'signatures'), 524288::bigint, 'signatures bucket caps files at 512 KB');

-- ===== constraint =====
select has_column('public', 'institutions', 'default_signature_path', 'default_signature_path exists');
select lives_ok($$update public.institutions set default_signature_path = '10000000-0000-0000-0000-000000000029/20000000-0000-4000-8000-000000000001.png'
                  where id = '10000000-0000-0000-0000-000000000029'$$, 'service side stores a valid path');
select throws_ok($$update public.institutions set default_signature_path = '../x.png' where id = '10000000-0000-0000-0000-000000000029'$$, '23514', null, 'path traversal rejected');
select throws_ok($$update public.institutions set default_signature_path = 'https://evil.example/s.png' where id = '10000000-0000-0000-0000-000000000029'$$, '23514', null, 'URL rejected');
select throws_ok($$update public.institutions set default_signature_path = '10000000-0000-0000-0000-000000000029/20000000-0000-4000-8000-000000000001.jpg' where id = '10000000-0000-0000-0000-000000000029'$$, '23514', null, 'non-PNG name rejected');

-- ===== owner (inst admin) =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000029a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select default_signature_path from public.institutions where id = '10000000-0000-0000-0000-000000000029'),
  '10000000-0000-0000-0000-000000000029/20000000-0000-4000-8000-000000000001.png', 'owner reads whether a signature is set');
select throws_ok($$update public.institutions set default_signature_path = null where id = '10000000-0000-0000-0000-000000000029'$$, '42501', null, 'owner cannot write the signature path directly (API only)');
reset role;

-- ===== anon =====
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$select default_signature_path from public.institutions$$, '42501', null, 'anon cannot read the signature path');
reset role;

select is((select default_signature_path from public.institutions where id = '10000000-0000-0000-0000-000000000029'),
  '10000000-0000-0000-0000-000000000029/20000000-0000-4000-8000-000000000001.png', 'path unchanged by client attempts');

select * from finish();
rollback;
