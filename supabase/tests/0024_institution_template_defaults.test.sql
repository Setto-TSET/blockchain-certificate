-- 0024: institution template defaults — values are constrained, members read them, nobody writes them from the client, anon never sees them.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ===== fixtures (run as postgres) =====
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000024a1', 'tdo@test.local', '{"role":"educator","first_name":"Owner"}'),
  ('00000000-0000-0000-0000-0000000024b2', 'tdi@test.local', '{"role":"educator","first_name":"Issuer"}'),
  ('00000000-0000-0000-0000-0000000024c3', 'tdx@test.local', '{"role":"learner","first_name":"Outsider"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-0000000024a1', 'Inst T', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-0000000024a1', 'owner', 'active'),
  ('10000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-0000000024b2', 'issuer', 'active');

-- ===== constraints =====
select has_column('public', 'institutions', 'default_template', 'default_template exists');
select has_column('public', 'institutions', 'default_signer_name', 'default_signer_name exists');
select has_column('public', 'institutions', 'default_signer_title', 'default_signer_title exists');
select lives_ok($$update public.institutions set default_template = 'award', default_signer_name = 'ดร.สมศักดิ์', default_signer_title = 'อธิการบดี'
                  where id = '10000000-0000-0000-0000-000000000024'$$, 'service side stores valid defaults');
select lives_ok($$update public.institutions set default_template = null where id = '10000000-0000-0000-0000-000000000024'$$, 'null template = system default (classic)');
select throws_ok($$update public.institutions set default_template = 'neon' where id = '10000000-0000-0000-0000-000000000024'$$, '23514', null, 'unknown template rejected');
select throws_ok($$update public.institutions set default_signer_name = repeat('ก', 81) where id = '10000000-0000-0000-0000-000000000024'$$, '23514', null, 'signer name over 80 chars rejected');
select throws_ok($$update public.institutions set default_signer_title = repeat('ก', 81) where id = '10000000-0000-0000-0000-000000000024'$$, '23514', null, 'signer title over 80 chars rejected');
update public.institutions set default_template = 'modern' where id = '10000000-0000-0000-0000-000000000024';

-- ===== owner (inst admin) =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000024a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select default_template from public.institutions where id = '10000000-0000-0000-0000-000000000024'), 'modern', 'owner reads the default template');
select throws_ok($$update public.institutions set default_template = 'classic' where id = '10000000-0000-0000-0000-000000000024'$$, '42501', null, 'owner cannot write defaults directly (API only)');
select throws_ok($$update public.institutions set default_signer_name = 'x' where id = '10000000-0000-0000-0000-000000000024'$$, '42501', null, 'owner cannot write signer directly');
select lives_ok($$update public.institutions set website = 'https://t.example' where id = '10000000-0000-0000-0000-000000000024'$$, 'owner still edits contact fields (0014 unchanged)');
reset role;

-- ===== issuer (pre-fills the issue form) =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000024b2","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select default_signer_name from public.institutions where id = '10000000-0000-0000-0000-000000000024'), 'ดร.สมศักดิ์', 'issuer reads the default signer');
select throws_ok($$update public.institutions set default_template = 'classic' where id = '10000000-0000-0000-0000-000000000024'$$, '42501', null, 'issuer cannot write defaults');
reset role;

-- ===== outsider =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000024c3","role":"authenticated","amr":[{"method":"otp"}]}';
select throws_ok($$update public.institutions set default_template = 'classic' where id = '10000000-0000-0000-0000-000000000024'$$, '42501', null, 'outsider cannot write defaults');
reset role;

-- ===== anon =====
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select name from public.institutions where id = '10000000-0000-0000-0000-000000000024'), 'Inst T', 'anon still reads public columns of an approved institution');
select throws_ok($$select default_signer_name from public.institutions$$, '42501', null, 'anon cannot read the default signer');
select throws_ok($$select default_template from public.institutions$$, '42501', null, 'anon cannot read the default template');
reset role;

select is((select default_template || '/' || default_signer_name from public.institutions where id = '10000000-0000-0000-0000-000000000024'), 'modern/ดร.สมศักดิ์', 'defaults unchanged by client attempts');

select * from finish();
rollback;
