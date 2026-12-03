-- Demo data for local development only (run by `supabase db reset`).
-- All names are fictitious.

insert into public.regions (id, name)
values ('00000000-0000-0000-0000-0000000000a1', 'Demo Region');

insert into public.communities (id, region_id, name)
values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'Demo Community A'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'Demo Community B');

insert into public.members (community_id, name, email, phone, person_type)
values
  ('00000000-0000-0000-0000-0000000000c1', 'Alice Martin', 'alice@example.com', '0151 0000001', 'member'),
  ('00000000-0000-0000-0000-0000000000c1', 'Bruno Keller', null, '0151 0000002', 'member'),
  ('00000000-0000-0000-0000-0000000000c1', 'Chloé Weber', null, null, 'visitor'),
  ('00000000-0000-0000-0000-0000000000c2', 'David Neumann', 'david@example.com', null, 'member');
