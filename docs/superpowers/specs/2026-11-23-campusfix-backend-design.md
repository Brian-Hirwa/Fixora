# CampusFix Backend (Phase 3) — Design

**Date:** 2026-11-23
**Scope:** The complete Express + TypeScript API, SQL schema and migrations, and generated
Swagger/OpenAPI documentation. No frontend work.

---

## 1. Goal

`server/` currently contains only `.env.example`. This spec covers building the whole Phase 3
API: enough surface that Phase 4 can delete the `localStorage` persistence in
`client/src/context/AppContext.tsx` and talk to a real database instead.

Success means:

- Every piece of state the frontend keeps in `localStorage` has an HTTP endpoint behind it.
- The repair workflow's rules live in the server, not the client.
- `npm test` in `server/` runs and passes on this machine, with no Postgres install.
- `/api/docs` serves browsable, accurate API documentation.

## 2. Decisions taken before design

| Decision | Choice | Why |
| --- | --- | --- |
| Database access | `pg` (node-postgres) against `DATABASE_URL` | One connection string works for Supabase's Postgres *and* a local/in-process Postgres, so the API is testable without live credentials. |
| Authentication | Verify Supabase Auth JWTs offline | Supabase signs access tokens with the project JWT secret; verifying locally needs no network call and no service-role key. Roles live in our own `profiles` table. |
| API surface | Full parity with the frontend's `AppContext` | Phase 4 needs all of it; anything less leaves `localStorage` in place. |

## 3. Architecture

Four layers. Each one is testable without starting the layer above it.

```
routes/        HTTP only: validate input, call a service, shape the response
services/      domain rules: status machine, role gates, stock limits, audit trail
repositories/  SQL; the only layer that knows table or column names
db/            a Db interface: { query(sql, params) => { rows } }
```

### 3.1 The `Db` interface

```ts
export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>
}
```

Production supplies a `pg.Pool`-backed implementation. Tests supply a **PGlite**-backed one
(real Postgres compiled to WebAssembly, running in-process) with the same migration files
applied. Because both are genuine Postgres, tests exercise real `CHECK` constraints, foreign
keys and transaction rollback — no query mocking anywhere in the suite.

### 3.2 App factory

`createApp({ db }): express.Express` — no module-level singletons, no `app.listen` inside the
module. `src/index.ts` is the only file that reads the environment and binds a port, so
supertest can construct an isolated app per test file.

### 3.3 Directory layout

```
server/
  package.json
  tsconfig.json
  vitest.config.ts
  .env.example
  src/
    index.ts                  entry point: env + listen
    app.ts                    createApp({ db })
    config/env.ts             Zod-validated environment
    db/
      types.ts                the Db interface
      pool.ts                 pg Pool implementation
      migrate.ts              applies supabase/migrations/*.sql, tracked in schema_migrations
    middleware/
      requestId.ts
      requireAuth.ts          verifies the JWT, loads the profile
      requireRole.ts          role gate
      validate.ts             Zod validation of body / query / params
      notFound.ts
      errorHandler.ts         the single place that formats errors
    lib/
      ApiError.ts
      asyncHandler.ts
      pagination.ts
      mapKeys.ts              snake_case <-> camelCase
    schemas/                  Zod schemas; the source of truth for validation AND docs
    repositories/
    services/
    routes/
    docs/
      openapi.ts              builds the OpenAPI 3.1 document from the Zod schemas
      swagger.ts              mounts Swagger UI
  scripts/
    dev-token.ts              mints a Supabase-compatible JWT for local use
    seed.ts                   loads the demo dataset
  tests/
    helpers/                  PGlite Db, app factory, token helpers
    *.test.ts
supabase/migrations/
  0001_schema.sql
  0002_rls.sql
  0003_seed.sql
docs/
  api.md                      how to run, authenticate and explore the API
  schema.md                   table-by-table notes
```

## 4. Data model

Postgres, created by `supabase/migrations/0001_schema.sql`. Enumerated values use `text` with
`CHECK` constraints rather than Postgres `enum` types, because adding a value later is a plain
constraint change instead of a type migration.

### `profiles`

Primary key is the Supabase `auth.users.id`, so a row is the application's view of an
authenticated user.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | matches `auth.users.id` |
| `email` | `text` unique not null | |
| `full_name` | `text` not null | |
| `role` | `text` not null | `admin` \| `technician` \| `staff` |
| `role_title` | `text` | e.g. "Director of Campus Operations" |
| `department` | `text` | |
| `avatar_initials` | `text` | |
| `created_at` / `updated_at` | `timestamptz` | |

### `technicians`

A 1:1 detail table on a technician's profile. Kept separate so staff and admin rows do not
carry null trade columns.

| Column | Type | Notes |
| --- | --- | --- |
| `profile_id` | `uuid` PK, FK → `profiles(id)` on delete cascade | |
| `specialty` | `text` not null | |
| `phone` | `text` | |
| `duty_status` | `text` not null | `On Duty` \| `Dispatched` \| `Off Duty` |

`activeJobsCount` and `completedJobsTotal` are **not stored**. They are computed by aggregate
over `repairs` at read time, because stored counters drift from reality.

### `assets`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `asset_tag` | `text` unique not null | e.g. `AST-AV-2024-001` |
| `name` | `text` not null | |
| `category` | `text` not null | |
| `building` / `room` | `text` not null | |
| `status` | `text` not null | `Operational` \| `Needs Repair` \| `In Maintenance` \| `Decommissioned` |
| `serial_number` | `text` | |
| `purchase_date` / `warranty_expiry` / `last_serviced` | `date` | nullable |
| `created_at` / `updated_at` | `timestamptz` | |

### `inventory_items`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `sku` | `text` unique not null | |
| `name` / `category` / `unit` / `shelf_location` | `text` | |
| `quantity` | `integer` not null default 0 | `CHECK (quantity >= 0)` |
| `min_threshold` | `integer` not null default 0 | `CHECK (min_threshold >= 0)` |
| `unit_cost` | `numeric(10,2)` not null default 0 | |

### `repairs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | the API identifier |
| `ticket_number` | `text` unique not null | `REP-` + 6 digits from a sequence starting at 143 |
| `title` / `description` | `text` not null | |
| `asset_id` | `uuid` FK → `assets(id)` on delete set null | optional |
| `building` / `room` | `text` not null | |
| `category` | `text` not null | `Electrical` \| `Plumbing` \| `HVAC` \| `Furniture` \| `IT / AV` \| `Structural` |
| `priority` | `text` not null | `Urgent` \| `High` \| `Medium` \| `Low` |
| `status` | `text` not null default `Submitted` | the six workflow states |
| `reported_by` | `uuid` FK → `profiles(id)` not null | |
| `assigned_technician_id` | `uuid` FK → `technicians(profile_id)` on delete set null | |
| `estimated_hours` | `numeric(5,2)` | |
| `created_at` / `updated_at` | `timestamptz` | |

Indexes on `status`, `priority`, `assigned_technician_id`, `asset_id` and `created_at`, since
every list view filters or sorts on those.

### `repair_activities`

Append-only. No update or delete path is exposed.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `repair_id` | `uuid` FK → `repairs(id)` on delete cascade | |
| `actor_id` | `uuid` FK → `profiles(id)` | nullable for system entries |
| `action` | `text` not null | |
| `note` | `text` | |
| `created_at` | `timestamptz` not null default now() | |

### `repair_parts`

Replaces the frontend's `partsUsed: string[]` with a real link to stock, so parts consumption
is traceable to an inventory row.

| Column | Type | Notes |
| --- | --- | --- |
| `repair_id` | `uuid` FK → `repairs(id)` on delete cascade | composite PK with item |
| `inventory_item_id` | `uuid` FK → `inventory_items(id)` on delete restrict | |
| `quantity` | `integer` not null | `CHECK (quantity > 0)` |

### Derived response fields

- `location` — `"{building} · {room}"`, computed in the response mapper. Not stored, because a
  stored copy would disagree with its own parts after an edit.
- `isLowStock` — `quantity <= min_threshold`, computed in the response mapper.

### Row Level Security — `0002_rls.sql`

RLS is enabled on every table with policies keyed on the JWT's `sub` and the caller's
`profiles.role`: staff read all repairs and write their own, technicians write repairs assigned
to them, admins have full access.

**Documented honestly:** the Express API connects as the database owner, so these policies do
not constrain it — authorisation for API traffic is enforced by `requireAuth` / `requireRole`
and the service layer. The policies exist as defence in depth for any future path where the
browser queries Supabase directly with the anon key, and because an unprotected table in a
Supabase project is a real hazard. The same rules are therefore expressed twice, deliberately,
and `docs/schema.md` records that fact so the two do not quietly diverge.

## 5. Authentication and authorisation

```
Authorization: Bearer <supabase access token>
        |
   requireAuth -- verify HS256 signature with SUPABASE_JWT_SECRET (offline)
        |       -- check exp / aud
        |       -- load profiles row by token `sub`  ->  req.user = { id, email, role }
        |
   requireRole('admin')           -- 403 if the role does not match
        |
   route handler
```

A token that is missing, malformed, expired or wrongly signed yields `401 UNAUTHENTICATED`. A
valid token whose `sub` has no `profiles` row also yields `401`, with a message explaining the
profile is not provisioned. An authenticated caller lacking the required role yields
`403 FORBIDDEN`.

`npm run token -- --role admin` mints a token signed with the same secret, so the API and its
test suite run standalone with no Supabase project in existence.

## 6. API surface

All routes are mounted under `/api`. Responses are camelCase JSON.

```
GET    /api/health                      no auth; liveness + database reachability
GET    /api/me                          the caller's profile
PATCH  /api/me                          update own display fields
GET    /api/dashboard/stats             counts by status/priority, low-stock count, open-by-category

GET    /api/repairs                     filter: status, priority, category, assignedTo,
                                        assetId, building, q; sort; page/limit
POST   /api/repairs                     any authenticated role
GET    /api/repairs/:id                 includes asset, reporter, technician, activities, parts
PATCH  /api/repairs/:id                 editable fields only; admin, or reporter while Submitted
DELETE /api/repairs/:id                 admin only
POST   /api/repairs/:id/status          { status, note? } — runs the status machine
POST   /api/repairs/:id/assign          { technicianId } — admin only
GET    /api/repairs/:id/activities
POST   /api/repairs/:id/activities      { action, note? } — a manual note on the trail
POST   /api/repairs/:id/parts           { inventoryItemId, quantity } — consumes stock
DELETE /api/repairs/:id/parts/:itemId   returns stock

GET    /api/assets                      filter: status, category, building, q; page/limit
POST   /api/assets                      admin only; asset_tag generated if omitted
GET    /api/assets/:id                  includes open repair count
PATCH  /api/assets/:id                  admin only
DELETE /api/assets/:id                  admin only
POST   /api/assets/:id/status           { status } — admin or technician

GET    /api/inventory                   filter: category, lowStock, q; page/limit
POST   /api/inventory                   admin only; sku generated if omitted
GET    /api/inventory/:id
PATCH  /api/inventory/:id               admin only
DELETE /api/inventory/:id               admin only
POST   /api/inventory/:id/adjust        { delta, reason? } — admin or technician

GET    /api/technicians                 with computed active / completed job counts
GET    /api/technicians/:id             plus that technician's current workload
PATCH  /api/technicians/:id             own duty status, or admin

GET    /api/docs                        Swagger UI
GET    /api/docs/openapi.json           the raw OpenAPI 3.1 document
```

### Conventions

- **List envelope:** `{ data: [...], meta: { page, limit, total, totalPages } }`. `limit`
  defaults to 20 and is capped at 100.
- **Single resource:** the object itself, not wrapped.
- **Validation:** every body, query and path parameter passes through a Zod schema before a
  handler runs. Unknown body keys are stripped.

## 7. Domain rules

These live in `services/` and are the heart of what the test suite proves.

### 7.1 Status machine

```
Submitted --> Assigned --> In Progress --> Completed --> Verified
                                ^   |
                                |   v
                          Awaiting Parts
```

Permitted transitions, and nothing else:

| From | To |
| --- | --- |
| `Submitted` | `Assigned` |
| `Assigned` | `In Progress` |
| `In Progress` | `Awaiting Parts`, `Completed` |
| `Awaiting Parts` | `In Progress` |
| `Completed` | `Verified` |
| `Verified` | — terminal |

Any other pair is `409 INVALID_TRANSITION`, naming the current status and the legal next ones.

### 7.2 Who may do what

| Action | admin | technician | staff |
| --- | --- | --- | --- |
| Create a repair | yes | yes | yes |
| Read repairs | all | all | all |
| Edit repair fields | yes | no | own, while `Submitted` |
| Advance status | yes | only repairs assigned to them | no |
| Mark `Verified` | yes | no | no |
| Assign a technician | yes | no | no |
| Delete a repair | yes | no | no |
| Create / edit assets, inventory | yes | no | no |
| Change asset status, adjust stock | yes | yes | no |

### 7.3 Side effects, each inside one transaction

- Creating a repair that references an asset sets that asset to `Needs Repair` unless it is
  already `Decommissioned`.
- Assigning a technician to a `Submitted` repair also moves it to `Assigned`.
- Moving a repair to `Completed` or `Verified` sets a referenced asset back to `Operational`
  and stamps `last_serviced` with the current date.
- Recording a part consumes stock, and removing it returns stock.
- **Every** mutation appends a `repair_activities` row describing actor and action, written in
  the same transaction as the change itself. A failed write leaves no orphan audit entry.

### 7.4 Stock rules

Adjustments are signed deltas, never absolute values, so two concurrent adjustments cannot
clobber each other. The `CHECK (quantity >= 0)` constraint is the backstop; the service returns
`422 INSUFFICIENT_STOCK` with the available quantity rather than surfacing a constraint error.

## 8. Errors

One shape, from one middleware:

```json
{ "error": { "code": "INVALID_TRANSITION", "message": "...", "details": {} } }
```

| HTTP | Code |
| --- | --- |
| 400 | `BAD_REQUEST` |
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT`, `INVALID_TRANSITION` |
| 422 | `VALIDATION_FAILED`, `INSUFFICIENT_STOCK` |
| 500 | `INTERNAL_ERROR` |

`VALIDATION_FAILED` carries `details.fieldErrors` from Zod. Unexpected errors log with the
request id server-side and return a bare `INTERNAL_ERROR` — no stack traces over the wire.

Hardening: `helmet`, `cors` restricted to `CORS_ORIGIN`, a 1 MB JSON body cap, and
`express-rate-limit` on mutating routes.

## 9. Swagger / OpenAPI

The OpenAPI 3.1 document is **generated from the same Zod schemas that validate requests**, so
the published contract cannot drift from enforced behaviour — the failure mode of hand-written
YAML and of JSDoc annotations alike.

- `GET /api/docs` — Swagger UI, with the bearer security scheme declared so a dev token can be
  pasted into **Authorize** and endpoints exercised from the browser.
- `GET /api/docs/openapi.json` — the raw document.
- Tagged by resource: Health, Me, Dashboard, Repairs, Assets, Inventory, Technicians.
- Every endpoint documents its success schema and its real error responses; the error shape and
  the pagination envelope are reusable components.
- Each schema carries a realistic example drawn from the seed dataset, so the UI shows a
  populated response rather than `"string"`.

## 10. Testing

Vitest + supertest, with PGlite as the database. Each test file gets a fresh database with the
real migrations applied, and seeds only the rows that test needs.

| Area | What is proven |
| --- | --- |
| Auth | missing, malformed, expired and wrongly-signed tokens all 401; unprovisioned `sub` 401; role gates 403 |
| Status machine | every legal transition succeeds; a representative set of illegal ones 409 |
| Role rules | a technician cannot advance someone else's repair; only admin verifies and assigns |
| Side effects | asset flips to `Needs Repair` on report and back to `Operational` on completion; activity row written per mutation; a failed mutation rolls back both |
| Stock | delta adjustments; refusal below zero; parts consume and return stock |
| Lists | filtering, sorting, pagination envelope and `limit` cap |
| Errors | each code returns its documented shape |
| Docs | the generated OpenAPI document parses and validates, and every mounted route appears in it |

The last row matters: it is what stops the documentation from rotting as routes are added.

## 11. Deliverables

1. `server/` — the full TypeScript Express API described above.
2. `supabase/migrations/` — `0001_schema.sql`, `0002_rls.sql`, `0003_seed.sql`.
3. `server/scripts/` — `dev-token.ts`, `seed.ts`, migration runner.
4. `server/tests/` — the suite in section 10, passing.
5. `/api/docs` — Swagger UI from a generated OpenAPI 3.1 document.
6. `docs/api.md` and `docs/schema.md`; `README.md` and `server/.env.example` updated, with the
   Phase 3 status table corrected to reflect what actually works.

## 12. Out of scope

No frontend changes. No photo attachments, email notification or CSV export. No realtime
subscriptions. No deployment configuration. The Phase 4 client integration is a separate piece
of work.
