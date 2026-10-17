begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'e1@test.local', '{"role":"educator"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'e2@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'e3@test.local', '{"role":"learner"}');
update public.profiles set role = 'platform_admin' where id = '00000000-0000-0000-0000-0000000000e3';

select is(has_function_privilege('anon', 'public.register_institution(uuid,text,text,text,text)', 'execute'), false, 'anon cannot register directly');
select is(has_function_privilege('authenticated', 'public.register_institution(uuid,text,text,text,text)', 'execute'), false, 'authenticated cannot register directly');

set local role service_role;
select isnt(public.register_institution('00000000-0000-0000-0000-0000000000e1', 'สถาบันทดสอบ', 'กรุงเทพฯ', 'c@x.th', null), null, 'returns new id');
reset role;

select is((select status::text from public.institutions where owner_id = '00000000-0000-0000-0000-0000000000e1'), 'pending', 'institution pending');
select is((select member_role::text || '/' || status::text from public.institution_members m join public.institutions i on i.id = m.institution_id
           where i.owner_id = '00000000-0000-0000-0000-0000000000e1'), 'owner/active', 'owner membership active');
select is((select count(*)::int from public.verification_requests v join public.institutions i on i.id = v.institution_id
           where i.owner_id = '00000000-0000-0000-0000-0000000000e1'), 1, 'verification request created');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'institution_admin', 'educator becomes institution_admin');
select ok((select count(*) >= 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000e3' and type = 'new_verification_request'), 'staff notified');

set local role service_role;
select throws_ok($$select public.register_institution('00000000-0000-0000-0000-0000000000e1', 'อีกแห่ง', 'x', null, null)$$, 'P0001', 'already_registered', 'second pending registration refused');
select lives_ok($$select public.register_institution('00000000-0000-0000-0000-0000000000e3', 'ของแอดมิน', 'x', null, null)$$, 'staff can register');
reset role;
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e3'), 'platform_admin', 'staff role is not downgraded');

select * from finish();
rollback;
