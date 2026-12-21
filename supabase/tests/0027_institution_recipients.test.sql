-- D-059: issuers read their own institution's active members (name + email) to issue to them; nobody else does.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000027a1', 'owner27@test.local', '{"role":"educator","first_name":"Owner"}'),
  ('00000000-0000-0000-0000-0000000027a2', 'issuer27@test.local', '{"role":"educator","first_name":"Issuer"}'),
  ('00000000-0000-0000-0000-0000000027a3', 'member27@test.local', '{"role":"learner","first_name":"Member"}'),
  ('00000000-0000-0000-0000-0000000027a4', 'asker27@test.local', '{"role":"learner","first_name":"Asker"}'),
  ('00000000-0000-0000-0000-0000000027a5', 'outsider27@test.local', '{"role":"learner","first_name":"Out"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027a1', 'Inst 27', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027a1', 'owner', 'active'),
  ('10000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027a2', 'issuer', 'active'),
  ('10000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027a3', 'member', 'active'),
  ('10000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027a4', 'member', 'pending');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000027a2","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.institution_recipients('10000000-0000-0000-0000-0000000027a0')), 3, 'an issuer sees the 3 active people (not the pending request)');
select is((select email from public.institution_recipients('10000000-0000-0000-0000-0000000027a0') where name = 'Member'), 'member27@test.local', 'with their email');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000027a3","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.institution_recipients('10000000-0000-0000-0000-0000000027a0')), 0, 'a plain member sees nobody');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000027a5","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.institution_recipients('10000000-0000-0000-0000-0000000027a0')), 0, 'an outsider sees nobody');
reset role;

select * from finish();
rollback;
