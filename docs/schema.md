# Database schema

Postgres. Created by the migrations in [`../supabase/migrations`](../supabase/migrations),
applied in filename order by `npm run migrate`.

The files run unchanged on a Supabase project, on a plain Postgres 13+ database, and on
the in-process PGlite instance the test suite uses. Nothing in them requires an extension
or the Supabase `auth` schema, which is what makes that true.

```
profiles ──1:1── technicians
    │                 │
    │ reported_by     │ assigned_technician_id
    ▼                 ▼
  repairs ────────────┘
    │  │  └── asset_id ──▶ assets
    │  └───── repair_parts ──▶ inventory_items
    └──────── repair_activities
```

---

## Tables

### `profiles`

The application's record of an authenticated user.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | The Supabase `auth.users.id` |
| `email` | `text` unique not null | |
| `full_name` | `text` not null | |
| `role` | `text` not null | `admin` \| `technician` \| `staff` |
| `role_title` | `text` | e.g. "Director of Campus Operations" |
| `department` | `text` | |
| `avatar_initials` | `text` | |
| `created_at`, `updated_at` | `timestamptz` | |

**No foreign key to `auth.users`.** The id is expected to hold that value, but declaring
the constraint would tie the migration to a Supabase-only schema and stop it running
anywhere else — including in the tests. The trade is explicit: portability, at the cost of
the database not enforcing that link.

### `technicians`

Trade detail for a profile whose role is `technician`, 1:1.

| Column | Type | Notes |
| --- | --- | --- |
| `profile_id` | `uuid` PK → `profiles(id)` cascade | |
| `specialty` | `text` not null | |
| `phone` | `text` | |
| `duty_status` | `text` not null | `On Duty` \| `Dispatched` \| `Off Duty` |

Kept separate from `profiles` so that staff and admin rows do not carry null trade
columns.

**`activeJobsCount` and `completedJobsTotal` are not columns here.** They are aggregated
from `repairs` on every read. A stored counter has to be maintained by every path that
touches a repair — assignment, reassignment, status change, deletion — and the first path
that forgets leaves the figure permanently wrong, with nothing to detect it. Counting is
cheap and cannot drift.

### `assets`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `asset_tag` | `text` unique not null | e.g. `AST-AV-2024-001` |
| `name`, `category` | `text` not null | |
| `building`, `room` | `text` not null | |
| `status` | `text` not null | `Operational` \| `Needs Repair` \| `In Maintenance` \| `Decommissioned` |
| `serial_number` | `text` | |
| `purchase_date`, `warranty_expiry`, `last_serviced` | `date` | |
| `created_at`, `updated_at` | `timestamptz` | |

Indexed on `status`, `category` and `building`.

### `inventory_items`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `sku` | `text` unique not null | |
| `name`, `category`, `unit`, `shelf_location` | `text` | |
| `quantity` | `integer` not null | `CHECK (quantity >= 0)` |
| `min_threshold` | `integer` not null | `CHECK (min_threshold >= 0)` |
| `unit_cost` | `numeric(10,2)` not null | `CHECK (unit_cost >= 0)` |

The quantity constraint is a backstop, not the main defence: the API checks against a
locked row first and returns `422 INSUFFICIENT_STOCK` with the figure available, which is
a far more useful answer than a constraint violation. Reaching the constraint would mean a
bug in the service layer.

### `repairs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | The API identifier |
| `ticket_number` | `text` unique not null | `REP-000143`, from `repair_ticket_seq` |
| `title`, `description` | `text` not null | |
| `asset_id` | `uuid` → `assets(id)` **on delete set null** | Optional |
| `building`, `room` | `text` not null | |
| `category` | `text` not null | Six values, see the migration |
| `priority` | `text` not null | `Urgent` \| `High` \| `Medium` \| `Low` |
| `status` | `text` not null | The six workflow states |
| `reported_by` | `uuid` not null → `profiles(id)` **restrict** | |
| `assigned_technician_id` | `uuid` → `technicians(profile_id)` **set null** | |
| `estimated_hours` | `numeric(5,2)` | |
| `created_at`, `updated_at` | `timestamptz` | |

Two identifiers on purpose. `id` is what the API uses; `ticket_number` is what a person
quotes. The sequence starts at 143, continuing from the demonstration data the frontend
already showed, so seeded and newly created tickets form one unbroken series.

The delete behaviours are deliberate. Deleting an asset leaves its repair history intact
with the link cleared. A profile that reported a repair cannot be deleted at all —
`restrict` — because a work order with no reporter is not a record worth keeping.

Indexed on `status`, `priority`, `assigned_technician_id`, `asset_id`, `reported_by` and
`created_at desc`: every list view filters or sorts on one of those.

### `repair_activities`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `repair_id` | `uuid` not null → `repairs(id)` cascade | |
| `actor_id` | `uuid` → `profiles(id)` set null | Null for system entries |
| `action` | `text` not null | |
| `note` | `text` | |
| `created_at` | `timestamptz` not null | |

Append-only. The API exposes no path that updates or deletes an entry, and the RLS
policies grant neither. Every mutation writes here inside the same transaction as the
change it describes, so a failed change leaves no orphan entry and a successful one is
never unrecorded.

### `repair_parts`

| Column | Type | Notes |
| --- | --- | --- |
| `repair_id` | `uuid` → `repairs(id)` cascade | composite PK |
| `inventory_item_id` | `uuid` → `inventory_items(id)` **restrict** | composite PK |
| `quantity` | `integer` not null | `CHECK (quantity > 0)` |

This replaces the frontend's `partsUsed: string[]`. A list of names records that *a* part
was used; a foreign key records *which* stock it came out of, which is what makes
consumption traceable and reversible. `restrict` stops an inventory item being deleted
while a repair still records having used it — that history is worth more than a tidy
catalogue, and the API says so with a 409.

---

## Conventions

**Enumerations are `text` with `CHECK` constraints**, not Postgres `enum` types. Adding a
value later is then an ordinary constraint change rather than a type migration, and the
permitted values stay readable in the table definition. The lists must match the Zod enums
in `server/src/schemas/common.ts`; a value accepted by one and rejected by the other would
surface as a 500.

**`updated_at` is maintained by a trigger** (`set_updated_at`) on every table that has it,
so it is correct regardless of which code path did the update.

**Derived values are not stored.** `location`, `isLowStock`, `openRepairCount` and the
technician job counts are computed on read. Each is cheap, and none can drift.

---

## Migrations

`npm run migrate` applies every `.sql` file in `supabase/migrations` that has not run yet,
in filename order, each inside its own transaction, recording the filename and a SHA-256
checksum in `schema_migrations`.

Editing a migration that has already been applied is refused with an explanatory error.
The database and the file would otherwise disagree silently, and the next deployment would
build a different schema from the same repository. Add a new migration instead; reset the
database if it is a development one.

The demonstration data lives in [`../supabase/seed.sql`](../supabase/seed.sql), **outside**
the migrations directory, so that a `migrate` against a real deployment can never insert
it. Apply it deliberately with `npm run seed`. Every statement is `ON CONFLICT DO NOTHING`,
so running it twice is harmless.

---

## Row Level Security, and what it does not do

`0002_rls.sql` enables RLS on every table and writes policies keyed on the caller's JWT
subject and their `profiles.role`.

**These policies do not constrain the CampusFix API.** It connects with an owner-level
role, which bypasses RLS entirely. Authorisation for API traffic is enforced in
`requireAuth` / `requireRole` and in the service layer, where the record being acted on is
in hand — which is the only place rules like "a technician may advance *this* repair
because it is assigned to them" can be decided at all.

The policies exist for two reasons, and both are real:

1. **Defence in depth** for any future path where the browser queries Supabase directly
   with the anon key — which the frontend is already configured for.
2. **A table with RLS disabled in a Supabase project is readable by anyone holding the
   anon key**, and that key ships inside the browser bundle. Leaving these tables
   unprotected would be a live hazard, not a theoretical one.

The consequence is that the same rules are expressed twice, deliberately. **Change one,
change the other.** Two places that can disagree is a genuine cost; it is accepted here
because the alternative — an unprotected Supabase project, or authorisation that cannot
see the record it is deciding about — is worse.

One limit worth naming: RLS cannot restrict an update to particular *columns*, so the
policy that lets a technician update an asset permits any column. The API narrows that to
`POST /api/assets/{id}/status`. The policy is the coarser of the two.

### Portability

The policies avoid Supabase's `auth.uid()` and the `auth` schema. They read the same
`request.jwt.claims` setting that `auth.uid()` reads, through two helpers defined in the
migration:

| Function | Returns |
| --- | --- |
| `campusfix_current_profile_id()` | The `sub` claim as a uuid, or null when absent |
| `campusfix_current_role()` | That profile's role. `SECURITY DEFINER`, so a policy on `profiles` that reads `profiles` does not recurse through itself |
| `campusfix_is_admin()` | Shorthand |

Grants for Supabase's `anon` and `authenticated` roles are wrapped in a guard that checks
`pg_roles` first, so the migration is a no-op in that respect on a database where those
roles do not exist. `anon` is granted nothing: CampusFix has no public data.
