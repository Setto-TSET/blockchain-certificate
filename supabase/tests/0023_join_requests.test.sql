-- D-051: an institution admin sees profiles of people asking to join or already in the institution —
-- not of people rejected/removed, and never of another institution's people.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000023a1', 'owner-a@test.local', '{"role":"educator","first_name":"OwnerA"}'),
  ('00000000-0000-0000-0000-0000000023b1', 'owner-b@test.local', '{"role":"educator","first_name":"OwnerB"}'),
  ('00000000-0000-0000-0000-0000000023c1', 'asker@test.local', '{"role":"learner","first_name":"Asker"}'),
  ('00000000-0000-0000-0000-0000000023c2', 'gone@test.local', '{"role":"learner","first_name":"Gone"}'),
  ('00000000-0000-0000-0000-0000000023c3', 'other@test.local', '{"role":"learner","first_name":"Other"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-0000000023a0', '00000000-0000-0000-0000-0000000023a1', 'Inst A', 'Bangkok', 'approved'),
  ('10000000-0000-0000-0000-0000000023b0', '00000000-0000-0000-0000-0000000023b1', 'Inst B', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-0000000023a0', '00000000-0000-0000-0000-0000000023a1', 'owner', 'active'),
  ('10000000-0000-0000-0000-0000000023b0', '00000000-0000-0000-0000-0000000023b1', 'owner', 'active'),
  ('10000000-0000-0000-0000-0000000023a0', '00000000-0000-0000-0000-0000000023c1', 'member', 'pending'),
  ('10000000-0000-0000-0000-0000000023a0', '00000000-0000-0000-0000-0000000023c2', 'member', 'removed'),
  ('10000000-0000-0000-0000-0000000023b0', '00000000-0000-0000-0000-0000000023c3', 'member', 'active');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000023a1","role":"authenticated","amr":[{"method":"otp"}]}';
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000023c1'), 1, 'owner A sees the person asking to join A');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000023c2'), 0, 'owner A no longer sees a rejected/removed person');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000023c3'), 0, 'owner A never sees institution B''s member');
select is((select count(*)::int from public.institution_members where institution_id = '10000000-0000-0000-0000-0000000023b0'), 0, 'owner A reads no membership rows of institution B');
reset role;

select ok(exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'notif_type' and e.enumlabel = 'join_rejected'), 'notif_type has join_rejected');

select * from finish();
rollback;
