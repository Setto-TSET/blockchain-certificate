begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

create table public.tmp_probe (id int);
create function public.tmp_probe_fn() returns int language sql as 'select 1';

select is(has_table_privilege('anon', 'public.tmp_probe', 'select'), false, 'anon has no default select on new tables');
select is(has_table_privilege('authenticated', 'public.tmp_probe', 'insert'), false, 'authenticated has no default insert on new tables');
select is(has_function_privilege('anon', 'public.tmp_probe_fn()', 'execute'), false, 'anon has no default execute on new functions');

select * from finish();
rollback;
