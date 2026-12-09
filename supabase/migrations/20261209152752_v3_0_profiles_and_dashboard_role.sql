-- v3.0 step 1: profiles, the login link trigger, dashboard_role()
-- Rules from docs/access-matrix.md Section 5 and 6 (lines 23 to 26).

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 320),
  display_name text not null check (char_length(display_name) between 1 and 200),
  role text not null check (role in ('esg_lead', 'procurement_lead')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated, public;
grant select on table public.profiles to authenticated;

-- line 23: a signed-in person reads only their own active profile; no write policy or grant exists (line 24)
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth_user_id = (select auth.uid()) and active);

-- seeded by email before any login exists
insert into public.profiles (email, display_name, role) values
  ('z.hatquai@sustainos.io', 'Zyad Hatquai', 'esg_lead'),
  ('z.hatquai@gmail.com', 'Zyad Hatquai', 'procurement_lead');

-- the helper every policy and function checks first: the role of the caller's active profile, or nothing
create function public.dashboard_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
    from public.profiles p
   where p.auth_user_id = (select auth.uid())
     and p.active
   limit 1
$$;

revoke execute on function public.dashboard_role() from public, anon;
grant execute on function public.dashboard_role() to authenticated;

-- line 25: a new login is linked to the profile with the same lower-cased email and an empty auth_user_id
create function public.link_login_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set auth_user_id = new.id
   where email = lower(new.email)
     and auth_user_id is null;
  return new;
end;
$$;

revoke execute on function public.link_login_to_profile() from public, anon, authenticated;

create trigger link_login_to_profile
  after insert on auth.users
  for each row execute function public.link_login_to_profile();
