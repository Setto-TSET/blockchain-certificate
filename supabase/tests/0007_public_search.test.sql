begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007a1', 'pub@test.local', '{"role":"learner","first_name":"สมหญิง","last_name":"ค้นเจอ","university":"มหาวิทยาลัยทดสอบ"}'),
  ('00000000-0000-0000-0000-0000000007a2', 'link@test.local', '{"role":"learner","first_name":"สมหญิง","last_name":"ลิงก์เท่านั้น"}'),
  ('00000000-0000-0000-0000-0000000007a3', 'priv@test.local', '{"role":"learner","first_name":"สมหญิง","last_name":"ส่วนตัว"}'),
  ('00000000-0000-0000-0000-0000000007a4', 'gone@test.local', '{"role":"learner","first_name":"สมหญิง","last_name":"ลบแล้ว"}'),
  ('00000000-0000-0000-0000-0000000007a5', 'off@test.local', '{"role":"learner","first_name":"สมหญิง","last_name":"ถูกระงับ"}');
update public.profiles set visibility = 'public', share_slug = 'pubslug001' where id = '00000000-0000-0000-0000-0000000007a1';
update public.profiles set visibility = 'link_only', share_slug = 'linkslug01' where id = '00000000-0000-0000-0000-0000000007a2';
update public.profiles set visibility = 'private' where id = '00000000-0000-0000-0000-0000000007a3';
update public.profiles set visibility = 'public', share_slug = 'goneslug01', deleted_at = now() where id = '00000000-0000-0000-0000-0000000007a4';
update public.profiles set visibility = 'public', share_slug = 'offslug001', is_active = false where id = '00000000-0000-0000-0000-0000000007a5';

insert into public.institutions (id, owner_id, name, address, status, wallet_address) values
  ('10000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007a1', 'วิทยาลัยค้นหาได้', 'Bangkok', 'approved', '0x00000000000000000000000000000000000007b1'),
  ('10000000-0000-0000-0000-0000000007b2', '00000000-0000-0000-0000-0000000007a1', 'วิทยาลัยค้นหารออนุมัติ', 'Bangkok', 'pending', null);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.search_public('สมหญิง') where kind = 'person'), 1, 'anon finds only the public, active, not deleted person');
select is((select slug from public.search_public('ค้นเจอ') where kind = 'person'), 'pubslug001', 'person result carries the share slug');
select is((select subtitle from public.search_public('ค้นเจอ') where kind = 'person'), 'มหาวิทยาลัยทดสอบ', 'person subtitle is the school');
select is((select count(*)::int from public.search_public('ลิงก์เท่านั้น')), 0, 'link_only person never appears');
select is((select count(*)::int from public.search_public('ส่วนตัว')), 0, 'private person never appears');
select is((select count(*)::int from public.search_public('วิทยาลัยค้นหา') where kind = 'institution'), 1, 'only the approved institution appears');
select is((select institution_id from public.search_public('วิทยาลัยค้นหา') where kind = 'institution'), '10000000-0000-0000-0000-0000000007b1'::uuid, 'institution result carries its id');
select is((select count(*)::int from public.search_public('ส')), 0, 'one-character query returns nothing');
select is((select count(*)::int from public.search_public('%')), 0, 'wildcards are matched literally');
select is((select count(*)::int from public.search_public(null)), 0, 'null query returns nothing');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000007a2","role":"authenticated"}';
select is((select count(*)::int from public.search_public('สมหญิง') where kind = 'person'), 1, 'signed-in users get the same results');
reset role;

-- Output columns are an allow-list: nothing that identifies a person beyond the public name.
select set_eq(
  $$select unnest(proargnames) from pg_proc where proname = 'search_public'$$,
  array['q', 'kind', 'title', 'subtitle', 'slug', 'institution_id'],
  'search_public columns are kind, title, subtitle, slug, institution_id only');
select ok(has_function_privilege('anon', 'public.search_public(text)', 'execute'), 'anon may execute search_public');

select * from finish();
rollback;
