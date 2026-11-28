-- D-057: owner memberships get a joined date; approved institutions' owners are verified (backfill logic re-run here).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000026a1', 'owner26@test.local', '{"role":"educator","first_name":"Owner"}');
insert into public.institutions (id, owner_id, name, address, status) values
  ('10000000-0000-0000-0000-0000000026a0', '00000000-0000-0000-0000-0000000026a1', 'Inst 26', 'Bangkok', 'approved');
insert into public.institution_members (institution_id, user_id, member_role, status) values
  ('10000000-0000-0000-0000-0000000026a0', '00000000-0000-0000-0000-0000000026a1', 'owner', 'active');

select isnt((select joined_at from public.institution_members where institution_id = '10000000-0000-0000-0000-0000000026a0'
             and user_id = '00000000-0000-0000-0000-0000000026a1'), null, 'a new owner membership gets a joined date');
select has_trigger('public', 'institution_members', 'owner_joined_at', 'owner_joined_at trigger exists');

select * from finish();
rollback;
