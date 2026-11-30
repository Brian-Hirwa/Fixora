-- ---------------------------------------------------------------------------
-- Row Level Security
--
-- IMPORTANT, and stated plainly: these policies do NOT constrain the CampusFix
-- Express API. The API connects with an owner-level role, which bypasses RLS,
-- and enforces authorisation itself in `requireAuth` / `requireRole` and the
-- service layer. See docs/schema.md.
--
-- The policies exist for two reasons:
--   1. Defence in depth for any future path where the browser talks to
--      Supabase directly with the anon key.
--   2. A table with RLS disabled in a Supabase project is exposed to anyone
--      holding the (public, browser-shipped) anon key. Leaving these tables
--      unprotected would be a real hazard, not a theoretical one.
--
-- The rules are therefore expressed twice, deliberately. Change one, change
-- the other.
--
-- Portability: this file avoids Supabase's `auth.uid()` and the `auth` schema
-- so it also runs on a plain Postgres database (and under PGlite in the test
-- suite). The helpers below read the same `request.jwt.claims` setting that
-- `auth.uid()` reads, and return null when it is absent.
-- ---------------------------------------------------------------------------

-- The calling user's id, taken from the JWT claims the connection carries.
create or replace function campusfix_current_profile_id() returns uuid as $$
declare
  claims text;
begin
  claims := current_setting('request.jwt.claims', true);
  if claims is null or claims = '' then
    return null;
  end if;
  return nullif(claims::json ->> 'sub', '')::uuid;
exception
  when others then
    return null;
end;
$$ language plpgsql stable;

-- The calling user's role. SECURITY DEFINER so that reading `profiles` from
-- inside a policy ON `profiles` does not recurse through that same policy.
create or replace function campusfix_current_role() returns text as $$
declare
  found_role text;
begin
  select p.role into found_role
    from profiles p
   where p.id = campusfix_current_profile_id();
  return found_role;
end;
$$ language plpgsql stable security definer set search_path = public;

create or replace function campusfix_is_admin() returns boolean as $$
  select coalesce(campusfix_current_role() = 'admin', false);
$$ language sql stable;

alter table profiles          enable row level security;
alter table technicians       enable row level security;
alter table assets            enable row level security;
alter table inventory_items   enable row level security;
alter table repairs           enable row level security;
alter table repair_activities enable row level security;
alter table repair_parts      enable row level security;

-- --------------------------------------------------------------------------
-- profiles
-- --------------------------------------------------------------------------
drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists profiles_update_own on profiles;
create policy profiles_update_own on profiles
  for update using (id = campusfix_current_profile_id() or campusfix_is_admin())
  with check (id = campusfix_current_profile_id() or campusfix_is_admin());

drop policy if exists profiles_admin_write on profiles;
create policy profiles_admin_write on profiles
  for insert with check (campusfix_is_admin());

drop policy if exists profiles_admin_delete on profiles;
create policy profiles_admin_delete on profiles
  for delete using (campusfix_is_admin());

-- --------------------------------------------------------------------------
-- technicians
-- --------------------------------------------------------------------------
drop policy if exists technicians_select on technicians;
create policy technicians_select on technicians
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists technicians_update on technicians;
create policy technicians_update on technicians
  for update using (profile_id = campusfix_current_profile_id() or campusfix_is_admin())
  with check (profile_id = campusfix_current_profile_id() or campusfix_is_admin());

drop policy if exists technicians_admin_insert on technicians;
create policy technicians_admin_insert on technicians
  for insert with check (campusfix_is_admin());

drop policy if exists technicians_admin_delete on technicians;
create policy technicians_admin_delete on technicians
  for delete using (campusfix_is_admin());

-- --------------------------------------------------------------------------
-- assets
--
-- A technician may update an asset because changing its condition is part of
-- the job. RLS cannot restrict that to the `status` column alone; the API
-- restricts technicians to POST /assets/:id/status.
-- --------------------------------------------------------------------------
drop policy if exists assets_select on assets;
create policy assets_select on assets
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists assets_update on assets;
create policy assets_update on assets
  for update using (campusfix_current_role() in ('admin', 'technician'))
  with check (campusfix_current_role() in ('admin', 'technician'));

drop policy if exists assets_admin_insert on assets;
create policy assets_admin_insert on assets
  for insert with check (campusfix_is_admin());

drop policy if exists assets_admin_delete on assets;
create policy assets_admin_delete on assets
  for delete using (campusfix_is_admin());

-- --------------------------------------------------------------------------
-- inventory_items
--
-- Same shape as assets: technicians adjust stock, admins own the catalogue.
-- --------------------------------------------------------------------------
drop policy if exists inventory_select on inventory_items;
create policy inventory_select on inventory_items
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists inventory_update on inventory_items;
create policy inventory_update on inventory_items
  for update using (campusfix_current_role() in ('admin', 'technician'))
  with check (campusfix_current_role() in ('admin', 'technician'));

drop policy if exists inventory_admin_insert on inventory_items;
create policy inventory_admin_insert on inventory_items
  for insert with check (campusfix_is_admin());

drop policy if exists inventory_admin_delete on inventory_items;
create policy inventory_admin_delete on inventory_items
  for delete using (campusfix_is_admin());

-- --------------------------------------------------------------------------
-- repairs
--
-- Everyone signed in can read the maintenance board - that visibility is the
-- point of the system. Writes are narrower: you report your own faults, the
-- assigned technician works them, admins do anything.
-- --------------------------------------------------------------------------
drop policy if exists repairs_select on repairs;
create policy repairs_select on repairs
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists repairs_insert_own on repairs;
create policy repairs_insert_own on repairs
  for insert with check (reported_by = campusfix_current_profile_id());

drop policy if exists repairs_update on repairs;
create policy repairs_update on repairs
  for update using (
    campusfix_is_admin()
    or assigned_technician_id = campusfix_current_profile_id()
    or (reported_by = campusfix_current_profile_id() and status = 'Submitted')
  )
  with check (
    campusfix_is_admin()
    or assigned_technician_id = campusfix_current_profile_id()
    or reported_by = campusfix_current_profile_id()
  );

drop policy if exists repairs_admin_delete on repairs;
create policy repairs_admin_delete on repairs
  for delete using (campusfix_is_admin());

-- --------------------------------------------------------------------------
-- repair_activities: append-only. No update or delete policy exists, so those
-- operations are denied to every non-owner role by default.
-- --------------------------------------------------------------------------
drop policy if exists repair_activities_select on repair_activities;
create policy repair_activities_select on repair_activities
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists repair_activities_insert on repair_activities;
create policy repair_activities_insert on repair_activities
  for insert with check (actor_id = campusfix_current_profile_id() or campusfix_is_admin());

-- --------------------------------------------------------------------------
-- repair_parts
-- --------------------------------------------------------------------------
drop policy if exists repair_parts_select on repair_parts;
create policy repair_parts_select on repair_parts
  for select using (campusfix_current_profile_id() is not null);

drop policy if exists repair_parts_write on repair_parts;
create policy repair_parts_write on repair_parts
  for insert with check (
    campusfix_is_admin()
    or exists (
      select 1 from repairs r
       where r.id = repair_id
         and r.assigned_technician_id = campusfix_current_profile_id()
    )
  );

drop policy if exists repair_parts_delete on repair_parts;
create policy repair_parts_delete on repair_parts
  for delete using (
    campusfix_is_admin()
    or exists (
      select 1 from repairs r
       where r.id = repair_id
         and r.assigned_technician_id = campusfix_current_profile_id()
    )
  );

-- --------------------------------------------------------------------------
-- Grants for Supabase's built-in roles.
--
-- Guarded, because `anon` and `authenticated` exist only in a Supabase
-- project. On a plain Postgres database (or PGlite) this block does nothing
-- rather than failing the migration.
-- --------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage, select on all sequences in schema public to authenticated;
  end if;

  -- The anon role gets nothing: CampusFix has no public, unauthenticated data.
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
  end if;
end
$$;
