begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- f1: signs up but never confirms; f2: confirms later; f3: created already confirmed (admin/auto-confirm)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'squat@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'late@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000f9', 'owner@test.local', '{"role":"learner"}');

insert into public.institutions (id, owner_id, name, address, status, wallet_address) values
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f9', 'สถาบันทดสอบ', 'ที่อยู่', 'approved', '0x00000000000000000000000000000000000000f1');
insert into public.certificates (id, cert_uid, institution_id, student_email, activity_name, doc_hash, status) values
  ('20000000-0000-0000-0000-0000000000f1', '0xf1', '10000000-0000-0000-0000-0000000000f1', 'late@test.local', 'ก', 'hf1', 'unclaimed'),
  ('20000000-0000-0000-0000-0000000000f2', '0xf2', '10000000-0000-0000-0000-0000000000f1', 'late@test.local', 'ข', 'hf2', 'revoked'),
  ('20000000-0000-0000-0000-0000000000f3', '0xf3', '10000000-0000-0000-0000-0000000000f1', 'late@test.local', 'ค', 'hf3', 'pending'),
  ('20000000-0000-0000-0000-0000000000f4', '0xf4', '10000000-0000-0000-0000-0000000000f1', 'squat@test.local', 'ง', 'hf4', 'unclaimed'),
  ('20000000-0000-0000-0000-0000000000f5', '0xf5', '10000000-0000-0000-0000-0000000000f1', 'auto@test.local', 'จ', 'hf5', 'unclaimed');

-- recipient lookup: confirmed accounts only
select is(public.confirmed_profile_id('squat@test.local'), null, 'unconfirmed account is not a recipient');
select is(public.confirmed_profile_id('nobody@test.local'), null, 'unknown email has no recipient');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f9';
select is(public.confirmed_profile_id(' OWNER@test.local '), '00000000-0000-0000-0000-0000000000f9'::uuid, 'confirmed account found, case and spaces ignored');

-- an unconfirmed signup does not take certificates
select is((select student_id from public.certificates where cert_uid = '0xf4'), null, 'unconfirmed signup claims nothing');

-- confirming binds every unowned certificate for that address
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f2';
select is((select count(*)::int from public.certificates where student_id = '00000000-0000-0000-0000-0000000000f2'), 3, 'confirm claims all three');
select is((select status::text from public.certificates where cert_uid = '0xf1'), 'verified', 'unclaimed becomes verified');
select is((select status::text from public.certificates where cert_uid = '0xf2'), 'revoked', 'revoked stays revoked');
select is((select status::text from public.certificates where cert_uid = '0xf3'), 'pending', 'pending stays pending');
select isnt((select claimed_at from public.certificates where cert_uid = '0xf1'), null, 'claimed_at set');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000f2' and type = 'cert_issued'), 1, 'one notification per claim');
select is((select title from public.notifications where user_id = '00000000-0000-0000-0000-0000000000f2'), 'มีเกียรติบัตรที่ออกให้คุณไว้แล้ว', 'claim notification uses the glossary word (0034)');
select is((select count(*)::int from public.certificates where cert_uid = '0xf4' and student_id is null), 1, 'other addresses untouched');

-- a later update of the same confirmed account does not claim again
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f2';
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000f2'), 1, 're-confirm does not notify again');

-- pending certificate finishing after the claim: status derived from the owner, never unclaimed
update public.certificates set status = 'unclaimed' where cert_uid = '0xf3';
select is((select status::text from public.certificates where cert_uid = '0xf3'), 'verified', 'owned certificate cannot be unclaimed');

-- account created already confirmed claims on insert
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000f3', 'auto@test.local', '{"role":"learner"}', now());
select is((select student_id from public.certificates where cert_uid = '0xf5'), '00000000-0000-0000-0000-0000000000f3'::uuid, 'auto-confirmed account claims on insert');

-- clients cannot call the lookup or the trigger function
select ok(not has_function_privilege('authenticated', 'public.confirmed_profile_id(text)', 'execute'), 'authenticated cannot look up recipients');
select ok(not has_function_privilege('anon', 'public.confirmed_profile_id(text)', 'execute'), 'anon cannot look up recipients');
select ok(not has_function_privilege('authenticated', 'public.claim_certificates()', 'execute'), 'authenticated cannot call claim');

-- the claimed owner reads the certificate; another user does not
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.certificates where cert_uid in ('0xf1', '0xf5')), 1, 'owner reads own claimed certificate only');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.certificates where cert_uid like '0xf%'), 0, 'unconfirmed squatter reads nothing');
reset role;

select * from finish();
rollback;
