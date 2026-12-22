begin;
select plan(1);
select is((select public from storage.buckets where id = 'certificates'), false, 'certificates bucket is private');
select * from finish();
rollback;
