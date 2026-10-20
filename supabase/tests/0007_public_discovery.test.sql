begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'e1@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'e2@test.local', '{"role":"learner"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'e3@test.local', '{"role":"learner"}');
update public.profiles set first_name = 'พิมพ์ชนก', last_name = 'สายรุ้ง', university = 'วิทยาลัยทดสอบ', visibility = 'public', share_slug = 'pubslug001'
  where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set first_name = 'ลิงก์', last_name = 'เท่านั้น', visibility = 'link_only', share_slug = 'linkslug01'
  where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set first_name = 'ส่วนตัว', last_name = 'มาก', visibility = 'private', share_slug = 'privslug01'
  where id = '00000000-0000-0000-0000-0000000000e3';

insert into public.institutions (id, owner_id, name, address, status, wallet_address) values
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'สถาบันทดสอบ', 'ที่อยู่', 'approved', '0x00000000000000000000000000000000000000e1');
insert into public.certificates (cert_uid, institution_id, student_id, activity_name, doc_hash, status, visibility, expires_at, issued_at) values
  ('0xe1', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'ใช้ได้', 'h1', 'verified', true, null, now()),
  ('0xe2', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'ซ่อน', 'h2', 'verified', false, null, now()),
  ('0xe3', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'เพิกถอน', 'h3', 'revoked', true, null, now()),
  ('0xe4', '10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'หมดอายุ', 'h4', 'verified', true, now() - interval '1 day', now());
insert into public.portfolio_items (student_id, title, file_url, is_public) values
  ('00000000-0000-0000-0000-0000000000e1', 'งานที่แชร์', 'e1/a.pdf', true),
  ('00000000-0000-0000-0000-0000000000e1', 'งานที่ซ่อน', 'e1/b.pdf', false);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

-- institutions: public columns only
select lives_ok($$select id, name, address, website, status from public.institutions$$, 'anon reads public institution columns');
select throws_ok($$select owner_id from public.institutions$$, '42501', null, 'anon cannot read owner_id');
select throws_ok($$select wallet_address from public.institutions$$, '42501', null, 'anon cannot read wallet_address');

-- search: only "public" profiles, only display fields, only valid certificates counted
select is(jsonb_array_length(public.search_public_profiles('')), 1, 'blank query lists public profiles only');
select is(public.search_public_profiles('สายรุ้ง') -> 0 ->> 'slug', 'pubslug001', 'search by last name');
select is(jsonb_array_length(public.search_public_profiles('วิทยาลัยทดสอบ')), 1, 'search by school');
select is(jsonb_array_length(public.search_public_profiles('เท่านั้น')), 0, 'link_only is not searchable');
select is((public.search_public_profiles('') -> 0 ->> 'cert_count')::int, 1, 'counts only visible, unexpired, verified certificates');
select is(public.search_public_profiles('') -> 0 ? 'email', false, 'no email in search results');
select is(jsonb_array_length(public.search_public_profiles('%')), 0, 'percent is a literal, not a wildcard');

-- shared portfolio by slug
select is(jsonb_array_length(public.get_public_portfolio('pubslug001') -> 'certificates'), 1, 'portfolio shows only valid certificates');
select is(public.get_public_portfolio('pubslug001') -> 'works' -> 0 ->> 'title', 'งานที่แชร์', 'portfolio shows shared works');
select is(jsonb_array_length(public.get_public_portfolio('pubslug001') -> 'works'), 1, 'hidden works stay hidden');
select is(public.get_public_portfolio('pubslug001') -> 'works' -> 0 ? 'file_url', false, 'no file paths');
select isnt(public.get_public_portfolio('linkslug01'), null, 'link_only opens by link');
select is(public.get_public_portfolio('privslug01'), null, 'private does not open');
select is(public.get_public_portfolio('nosuchslug'), null, 'unknown slug is null');
reset role;

select * from finish();
rollback;
