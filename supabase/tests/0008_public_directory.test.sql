begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'e1@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'e2@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'e3@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e4', 'e4@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e5', 'e5@test.local', '{"role":"learner"}');
update public.profiles set first_name = 'พิมพ์ชนก', last_name = 'สายรุ้ง', university = 'วิทยาลัยทดสอบ', visibility = 'public', share_slug = 'pubslug001'
  where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set first_name = 'ลิงก์', last_name = 'เท่านั้น', visibility = 'link_only', share_slug = 'linkslug01'
  where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set first_name = 'ส่วนตัว', last_name = 'มาก', visibility = 'private', share_slug = 'privslug01'
  where id = '00000000-0000-0000-0000-0000000000e3';
update public.profiles set first_name = 'ลบ', last_name = 'แล้ว', visibility = 'public', share_slug = 'goneslug01', deleted_at = now()
  where id = '00000000-0000-0000-0000-0000000000e4';
update public.profiles set first_name = 'ถูก', last_name = 'ระงับ', visibility = 'public', share_slug = 'offslug001', is_active = false
  where id = '00000000-0000-0000-0000-0000000000e5';

insert into public.institutions (id, owner_id, name, address, status, wallet_address) values
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'สถาบันทดสอบ', 'ที่อยู่', 'approved', '0x00000000000000000000000000000000000000e1'),
  ('10000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1', 'สถาบันรออนุมัติ', 'ที่อยู่', 'pending', null);
insert into public.certificates (cert_uid, institution_id, student_id, activity_name, doc_hash, status, visibility, expires_at, issued_at) values
  ('0xe1', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'ใช้ได้', 'h1', 'verified', true, null, now()),
  ('0xe2', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'ซ่อน', 'h2', 'verified', false, null, now()),
  ('0xe3', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'เพิกถอน', 'h3', 'revoked', true, null, now()),
  ('0xe4', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'หมดอายุ', 'h4', 'verified', true, now() - interval '1 day', now());

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

-- institutions: approved rows, public columns only
select lives_ok($$select id, name, address, contact_email, website, logo_url, status, approved_at, created_at from public.institutions$$, 'anon reads public institution columns');
select throws_ok($$select owner_id from public.institutions$$, '42501', null, 'anon cannot read owner_id');
select throws_ok($$select wallet_address from public.institutions$$, '42501', null, 'anon cannot read wallet_address');
select is((select count(*)::int from public.institutions where id in ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2')), 1, 'anon sees the approved institution, not the pending one');

-- people: only "public", active, not deleted; display fields only
select is((select count(*)::int from jsonb_array_elements(public.search_public_profiles('')) e where e ->> 'slug' in ('pubslug001', 'linkslug01', 'privslug01', 'goneslug01', 'offslug001')), 1, 'blank query lists only the public, active, not deleted profile');
select is(public.search_public_profiles('สายรุ้ง') -> 0 ->> 'slug', 'pubslug001', 'search by last name');
select is(jsonb_array_length(public.search_public_profiles('วิทยาลัยทดสอบ')), 1, 'search by school');
select is(jsonb_array_length(public.search_public_profiles('เท่านั้น')), 0, 'link_only is not searchable');
select is(jsonb_array_length(public.search_public_profiles('มาก')), 0, 'private is not searchable');
select is((public.search_public_profiles('สายรุ้ง') -> 0 ->> 'cert_count')::int, 1, 'counts only visible, unexpired, verified certificates');
select is(public.search_public_profiles('สายรุ้ง') -> 0 ? 'email', false, 'no email in results');
select is(public.search_public_profiles('สายรุ้ง') -> 0 ? 'address', false, 'no address in results');
select is(jsonb_array_length(public.search_public_profiles('%')), 0, 'percent is a literal, not a wildcard');
reset role;

select hasnt_function('public', 'search_public', array['text'], 'search_public (0007) is replaced');
select ok(has_function_privilege('anon', 'public.search_public_profiles(text)', 'execute'), 'anon may search people');

select * from finish();
rollback;
