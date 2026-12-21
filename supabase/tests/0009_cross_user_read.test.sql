-- Security gate (PROJECT_PLAN §13 Phase 5): user A cannot read or change user B's certificates or portfolio rows.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ===== fixtures (run as postgres) =====
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000009a1', 'xa@test.local', '{"role":"learner","first_name":"A"}'),
  ('00000000-0000-0000-0000-0000000009b2', 'xb@test.local', '{"role":"learner","first_name":"B"}'),
  ('00000000-0000-0000-0000-0000000009c3', 'xc@test.local', '{"role":"educator","first_name":"Issuer"}');

insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000009c3', 'Inst X', 'Bangkok', 'approved');
insert into public.certificates (cert_uid, institution_id, issued_by, student_id, activity_name, doc_hash, status) values
  ('0xa', '10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000009c3', '00000000-0000-0000-0000-0000000009a1', 'A camp', 'ha', 'verified'),
  ('0xb', '10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000009c3', '00000000-0000-0000-0000-0000000009b2', 'B camp', 'hb', 'verified');
insert into public.portfolio_items (student_id, title, file_url) values
  ('00000000-0000-0000-0000-0000000009a1', 'A work', '00000000-0000-0000-0000-0000000009a1/a.pdf'),
  ('00000000-0000-0000-0000-0000000009b2', 'B work', '00000000-0000-0000-0000-0000000009b2/b.pdf');

-- ===== as learner A =====
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000009a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.certificates where cert_uid in ('0xa', '0xb')), 1, 'A sees one certificate');
select is((select cert_uid from public.certificates where cert_uid in ('0xa', '0xb')), '0xa', 'the one A sees is A''s own');
select is((select count(*)::int from public.portfolio_items where student_id = '00000000-0000-0000-0000-0000000009b2'), 0, 'A cannot read B''s portfolio rows');
select is((select count(*)::int from public.portfolio_items where student_id = '00000000-0000-0000-0000-0000000009a1'), 1, 'A reads own portfolio row');
-- RLS hides B's rows from UPDATE/DELETE, so they affect 0 rows instead of raising.
update public.portfolio_items set title = 'hacked' where student_id = '00000000-0000-0000-0000-0000000009b2';
delete from public.portfolio_items where student_id = '00000000-0000-0000-0000-0000000009b2';
select throws_ok($$update public.certificates set status = 'revoked' where cert_uid = '0xb'$$, '42501', null, 'A cannot update certificates at all');
reset role;
select is((select title from public.portfolio_items where student_id = '00000000-0000-0000-0000-0000000009b2'), 'B work', 'B''s portfolio row unchanged and not deleted');
select is((select status::text from public.certificates where cert_uid = '0xb'), 'verified', 'B''s certificate unchanged');

-- ===== anon =====
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.certificates), 0, 'anon reads no certificates (public view goes through the API)');
select is((select count(*)::int from public.portfolio_items), 0, 'anon reads no portfolio rows');
reset role;

select * from finish();
rollback;
