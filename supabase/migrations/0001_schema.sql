-- ---------------------------------------------------------------------------
-- CampusFix schema
--
-- Runs unchanged on a Supabase project and on a plain Postgres 14+ database
-- (including the in-process PGlite instance the test suite uses). That is why
-- nothing here references Supabase's `auth` schema: `profiles.id` is expected
-- to hold the Supabase `auth.users.id` of the user, but no foreign key is
-- declared, so the migration does not need that schema to exist.
--
-- Enumerated values use text + CHECK rather than Postgres enum types. Adding a
-- value later is then an ordinary constraint change instead of a type
-- migration, and the allowed values stay readable in one place.
-- ---------------------------------------------------------------------------

-- No extensions are required: gen_random_uuid() has been part of core Postgres
-- since version 13. Requiring pgcrypto here would be the one thing in this
-- file that stops it running on a stock Postgres build.

-- --------------------------------------------------------------------------
-- profiles: the application's view of an authenticated user
-- --------------------------------------------------------------------------
create table if not exists profiles (
  id              uuid primary key,
  email           text not null unique,
  full_name       text not null,
  role            text not null default 'staff'
                    check (role in ('admin', 'technician', 'staff')),
  role_title      text,
  department      text,
  avatar_initials text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on column profiles.id is
  'Supabase auth.users.id for this user. No FK, so this schema also applies to a plain Postgres database.';

create index if not exists profiles_role_idx on profiles (role);

-- --------------------------------------------------------------------------
-- technicians: 1:1 trade detail for a profile whose role is technician
--
-- Separate table so staff and admin rows do not carry null trade columns.
-- Active and completed job counts are deliberately NOT stored here: they are
-- aggregated from `repairs` at read time, because stored counters drift.
-- --------------------------------------------------------------------------
create table if not exists technicians (
  profile_id  uuid primary key references profiles (id) on delete cascade,
  specialty   text not null,
  phone       text,
  duty_status text not null default 'Off Duty'
                check (duty_status in ('On Duty', 'Dispatched', 'Off Duty')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- assets: the school's register of equipment and fixtures
-- --------------------------------------------------------------------------
create table if not exists assets (
  id              uuid primary key default gen_random_uuid(),
  asset_tag       text not null unique,
  name            text not null,
  category        text not null,
  building        text not null,
  room            text not null,
  status          text not null default 'Operational'
                    check (status in ('Operational', 'Needs Repair', 'In Maintenance', 'Decommissioned')),
  serial_number   text,
  purchase_date   date,
  warranty_expiry date,
  last_serviced   date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists assets_status_idx   on assets (status);
create index if not exists assets_category_idx on assets (category);
create index if not exists assets_building_idx on assets (building);

-- --------------------------------------------------------------------------
-- inventory_items: spare-part stock
-- --------------------------------------------------------------------------
create table if not exists inventory_items (
  id             uuid primary key default gen_random_uuid(),
  sku            text not null unique,
  name           text not null,
  category       text not null,
  quantity       integer not null default 0 check (quantity >= 0),
  min_threshold  integer not null default 0 check (min_threshold >= 0),
  unit           text not null default 'units',
  shelf_location text,
  unit_cost      numeric(10, 2) not null default 0 check (unit_cost >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on constraint inventory_items_quantity_check on inventory_items is
  'Backstop for stock adjustments. The API refuses the adjustment first and returns INSUFFICIENT_STOCK.';

create index if not exists inventory_items_category_idx on inventory_items (category);

-- --------------------------------------------------------------------------
-- repairs: the work-order ticket
--
-- `id` is the API identifier. `ticket_number` is the human-facing reference
-- (REP-000143), drawn from a sequence that starts where the frontend's
-- demonstration data left off.
-- --------------------------------------------------------------------------
create sequence if not exists repair_ticket_seq start with 143;

create table if not exists repairs (
  id                     uuid primary key default gen_random_uuid(),
  ticket_number          text not null unique
                           default 'REP-' || lpad(nextval('repair_ticket_seq')::text, 6, '0'),
  title                  text not null,
  description            text not null,
  asset_id               uuid references assets (id) on delete set null,
  building               text not null,
  room                   text not null,
  category               text not null
                           check (category in ('Electrical', 'Plumbing', 'HVAC', 'Furniture', 'IT / AV', 'Structural')),
  priority               text not null default 'Medium'
                           check (priority in ('Urgent', 'High', 'Medium', 'Low')),
  status                 text not null default 'Submitted'
                           check (status in ('Submitted', 'Assigned', 'In Progress', 'Awaiting Parts', 'Completed', 'Verified')),
  reported_by            uuid not null references profiles (id) on delete restrict,
  assigned_technician_id uuid references technicians (profile_id) on delete set null,
  estimated_hours        numeric(5, 2) check (estimated_hours is null or estimated_hours >= 0),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Every list view in the application filters or sorts on these.
create index if not exists repairs_status_idx     on repairs (status);
create index if not exists repairs_priority_idx   on repairs (priority);
create index if not exists repairs_technician_idx on repairs (assigned_technician_id);
create index if not exists repairs_asset_idx      on repairs (asset_id);
create index if not exists repairs_reporter_idx   on repairs (reported_by);
create index if not exists repairs_created_at_idx on repairs (created_at desc);

-- --------------------------------------------------------------------------
-- repair_activities: append-only audit trail
--
-- One row per mutation, written in the same transaction as the change itself.
-- No update or delete path is exposed by the API.
-- --------------------------------------------------------------------------
create table if not exists repair_activities (
  id         uuid primary key default gen_random_uuid(),
  repair_id  uuid not null references repairs (id) on delete cascade,
  actor_id   uuid references profiles (id) on delete set null,
  action     text not null,
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists repair_activities_repair_idx
  on repair_activities (repair_id, created_at desc);

-- --------------------------------------------------------------------------
-- repair_parts: parts consumed by a repair
--
-- Replaces the frontend's `partsUsed: string[]` with a real link to stock, so
-- consumption is traceable to the inventory row it came out of. `on delete
-- restrict` stops an inventory item from being deleted while a repair still
-- records having used it.
-- --------------------------------------------------------------------------
create table if not exists repair_parts (
  repair_id         uuid not null references repairs (id) on delete cascade,
  inventory_item_id uuid not null references inventory_items (id) on delete restrict,
  quantity          integer not null check (quantity > 0),
  created_at        timestamptz not null default now(),
  primary key (repair_id, inventory_item_id)
);

-- --------------------------------------------------------------------------
-- updated_at maintenance
-- --------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists profiles_set_updated_at on profiles;
create trigger profiles_set_updated_at
  before update on profiles
  for each row execute function set_updated_at();

drop trigger if exists technicians_set_updated_at on technicians;
create trigger technicians_set_updated_at
  before update on technicians
  for each row execute function set_updated_at();

drop trigger if exists assets_set_updated_at on assets;
create trigger assets_set_updated_at
  before update on assets
  for each row execute function set_updated_at();

drop trigger if exists inventory_items_set_updated_at on inventory_items;
create trigger inventory_items_set_updated_at
  before update on inventory_items
  for each row execute function set_updated_at();

drop trigger if exists repairs_set_updated_at on repairs;
create trigger repairs_set_updated_at
  before update on repairs
  for each row execute function set_updated_at();
