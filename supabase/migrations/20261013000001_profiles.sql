-- Profiles: public-safe fields only. Private contact data lives in profile_private.
create type public.user_role as enum ('learner','educator','institution_admin','platform_admin','super_admin');
create type public.education_level as enum ('secondary','higher','other');
create type public.profile_visibility as enum ('public','link_only','private');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'learner',
  first_name text,
  last_name text,
  avatar_url text,
  bio text,
  skills text[] not null default '{}',
  university text,
  education_level public.education_level,
  position text,
  visibility public.profile_visibility not null default 'link_only',
  share_slug text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profile_private (
  id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  address text
);

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;

create function public.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role in ('platform_admin','super_admin') from public.profiles where id = auth.uid()),
    false)
$$;

-- profiles
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: read public" on public.profiles
  for select to anon, authenticated using (visibility = 'public' and is_active);
create policy "profiles: staff read" on public.profiles
  for select to authenticated using (public.is_platform_staff());
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Column grants are the role-change guard: `role`, `is_active`, `share_slug` are not updatable by clients.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (first_name, last_name, avatar_url, bio, skills, university, education_level, position, visibility)
  on public.profiles to authenticated;

-- profile_private
create policy "private: read own" on public.profile_private
  for select to authenticated using (id = (select auth.uid()));
create policy "private: update own" on public.profile_private
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.profile_private from anon, authenticated;
grant select on public.profile_private to authenticated;
grant update (address) on public.profile_private to authenticated;

-- Signup trigger. Only self-service roles are accepted from user metadata;
-- anything else (e.g. "super_admin") silently becomes learner.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_user_meta_data->>'role';
begin
  insert into public.profiles (id, role, first_name, last_name, university)
  values (
    new.id,
    case when requested in ('learner','educator','institution_admin')
         then requested::public.user_role else 'learner' end,
    left(new.raw_user_meta_data->>'first_name', 100),
    left(new.raw_user_meta_data->>'last_name', 100),
    left(new.raw_user_meta_data->>'university', 200)
  );
  insert into public.profile_private (id, email) values (new.id, new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
