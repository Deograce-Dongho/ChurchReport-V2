-- ChurchReport v2 — initial schema
--
-- Multi-community from the start:
--   region (e.g. "Frankfurt & Co")  ->  community (one assembly, e.g. Gießen)
--   every member, service and attendance row belongs to one community.
--
-- Roles:
--   superadmin  -> profiles.is_superadmin = true, sees and manages everything
--   admin       -> manages one community (members, services, attendance, users)
--   editor      -> writes reports and attendance for one community
--
-- Row Level Security is enabled on every table: the browser only ever sees
-- the rows of the communities the signed-in user belongs to.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.community_role as enum ('admin', 'editor');
create type public.person_type as enum ('member', 'visitor');
create type public.person_status as enum ('active', 'inactive');
create type public.presence_type as enum ('In person', 'Online');
create type public.service_kind as enum ('sunday', 'prayer', 'house_group', 'bible_study', 'other');
create type public.report_status as enum ('draft', 'published');

-- ---------------------------------------------------------------------------
-- Organisation
-- ---------------------------------------------------------------------------

create table public.regions (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now()
);

create table public.communities (
  id          uuid primary key default gen_random_uuid(),
  region_id   uuid references public.regions (id) on delete set null,
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (region_id, name)
);

-- One profile per Supabase Auth user, created automatically on sign-up.
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  display_name   text,
  locale         text not null default 'fr' check (locale in ('fr', 'en', 'de')),
  is_superadmin  boolean not null default false,
  created_at     timestamptz not null default now()
);

-- Which user works in which community, and with which role.
create table public.community_memberships (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  community_id  uuid not null references public.communities (id) on delete cascade,
  role          public.community_role not null default 'editor',
  created_at    timestamptz not null default now(),
  primary key (user_id, community_id)
);

-- ---------------------------------------------------------------------------
-- Church data (same fields as v1, plus community_id)
-- ---------------------------------------------------------------------------

create table public.members (
  id            uuid primary key default gen_random_uuid(),
  community_id  uuid not null references public.communities (id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  email         text,
  phone         text,
  person_type   public.person_type not null default 'member',
  status        public.person_status not null default 'active',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index members_community_idx on public.members (community_id);

create table public.services (
  id                 uuid primary key default gen_random_uuid(),
  community_id       uuid not null references public.communities (id) on delete cascade,
  kind               public.service_kind not null default 'sunday',
  status             public.report_status not null default 'published',
  service_date       timestamptz not null,
  preacher_name      text not null,
  sermon_title       text not null,
  sermon_key_points  text not null default '' check (length(sermon_key_points) <= 16383),
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index services_community_date_idx on public.services (community_id, service_date desc);

create table public.attendance (
  id             uuid primary key default gen_random_uuid(),
  community_id   uuid not null references public.communities (id) on delete cascade,
  service_id     uuid not null references public.services (id) on delete cascade,
  member_id      uuid not null references public.members (id) on delete cascade,
  presence_type  public.presence_type not null default 'In person',
  created_at     timestamptz not null default now(),
  unique (service_id, member_id)
);

create index attendance_service_idx on public.attendance (service_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger members_updated_at before update on public.members
  for each row execute function public.set_updated_at();
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Attendance must stay in the community of its service and member.
create or replace function public.check_attendance_community()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.services s where s.id = new.service_id and s.community_id = new.community_id)
     or not exists (select 1 from public.members m where m.id = new.member_id and m.community_id = new.community_id) then
    raise exception 'Service, member and attendance must belong to the same community';
  end if;
  return new;
end;
$$;

create trigger attendance_same_community before insert or update on public.attendance
  for each row execute function public.check_attendance_community();

-- ---------------------------------------------------------------------------
-- Helper functions used by the policies (security definer avoids RLS loops)
-- ---------------------------------------------------------------------------

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_superadmin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_community_member(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_superadmin()
      or exists (select 1 from public.community_memberships
                 where user_id = auth.uid() and community_id = target);
$$;

create or replace function public.is_community_admin(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_superadmin()
      or exists (select 1 from public.community_memberships
                 where user_id = auth.uid() and community_id = target and role = 'admin');
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.regions               enable row level security;
alter table public.communities           enable row level security;
alter table public.profiles              enable row level security;
alter table public.community_memberships enable row level security;
alter table public.members               enable row level security;
alter table public.services              enable row level security;
alter table public.attendance            enable row level security;

-- Regions and communities: readable by signed-in users who belong to them,
-- managed by superadmins only.
create policy regions_read on public.regions for select to authenticated
  using (public.is_superadmin() or exists (
    select 1 from public.communities c where c.region_id = regions.id and public.is_community_member(c.id)));
create policy regions_write on public.regions for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

create policy communities_read on public.communities for select to authenticated
  using (public.is_community_member(id));
create policy communities_write on public.communities for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

-- Profiles: everyone reads and edits their own; admins read the profiles of
-- people in their communities. is_superadmin can only be changed in SQL.
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_superadmin() or exists (
    select 1 from public.community_memberships m
    where m.user_id = profiles.id and public.is_community_admin(m.community_id)));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_superadmin = public.is_superadmin());

-- Memberships: users see their own; community admins manage their community.
create policy memberships_read on public.community_memberships for select to authenticated
  using (user_id = auth.uid() or public.is_community_admin(community_id));
create policy memberships_write on public.community_memberships for all to authenticated
  using (public.is_community_admin(community_id))
  with check (public.is_community_admin(community_id));

-- Members, services, attendance: any member of the community (admin or editor)
-- can read and write; deleting people is reserved to admins.
create policy members_read   on public.members for select to authenticated using (public.is_community_member(community_id));
create policy members_insert on public.members for insert to authenticated with check (public.is_community_member(community_id));
create policy members_update on public.members for update to authenticated
  using (public.is_community_member(community_id)) with check (public.is_community_member(community_id));
create policy members_delete on public.members for delete to authenticated using (public.is_community_admin(community_id));

create policy services_read   on public.services for select to authenticated using (public.is_community_member(community_id));
create policy services_insert on public.services for insert to authenticated with check (public.is_community_member(community_id));
create policy services_update on public.services for update to authenticated
  using (public.is_community_member(community_id)) with check (public.is_community_member(community_id));
create policy services_delete on public.services for delete to authenticated using (public.is_community_admin(community_id));

create policy attendance_read   on public.attendance for select to authenticated using (public.is_community_member(community_id));
create policy attendance_insert on public.attendance for insert to authenticated with check (public.is_community_member(community_id));
create policy attendance_update on public.attendance for update to authenticated
  using (public.is_community_member(community_id)) with check (public.is_community_member(community_id));
create policy attendance_delete on public.attendance for delete to authenticated using (public.is_community_member(community_id));
