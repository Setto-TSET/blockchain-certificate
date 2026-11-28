-- D-051: users ask to join an institution; the institution approves in คำขอเข้าร่วมสถาบัน.
-- Writes go through the API (service role). Here: a notification type for a declined request, and
-- institution admins stop seeing profiles of people who were rejected, withdrew, or were removed.

alter type public.notif_type add value if not exists 'join_rejected';

drop policy if exists "inst admin read members" on public.profiles;
create policy "inst admin read members" on public.profiles for select
  using (exists (select 1 from public.institution_members m
                 where m.user_id = profiles.id
                   and m.status in ('pending', 'active')
                   and public.is_inst_admin(m.institution_id)));
