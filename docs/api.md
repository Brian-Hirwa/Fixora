# CampusFix API

The Express + TypeScript API behind CampusFix: reporting faults, the asset register,
spare-part stock, technician assignment, and the repair workflow.

Browsable documentation is served by the API itself at **`/api/docs`**, generated from the
same Zod schemas that validate real requests. This file covers the parts a reader needs
before they get there: how to run it, how to authenticate, and the conventions every
endpoint follows.

---

## Running it

### Quickest: no database at all

```bash
cd server
npm install
npm run dev:memory
```

This starts an in-process Postgres (PGlite, compiled to WebAssembly), applies the real
migrations, loads the demonstration data, and prints a ready-made admin token. Open
<http://127.0.0.1:4000/api/docs>, paste that token into **Authorize**, and every endpoint
is callable from the browser.

The data lives in memory and is discarded when you stop the server. This is a development
convenience, not a deployment mode.

### Against a real database

```bash
cd server
cp .env.example .env     # then fill in DATABASE_URL and SUPABASE_JWT_SECRET
npm run migrate          # create the schema
npm run seed             # optional: load the demonstration data
npm run dev
```

`DATABASE_URL` accepts any Postgres connection string. For Supabase take it from
**Project Settings → Database → Connection string → URI**; for a local Postgres it looks
like `postgresql://postgres:postgres@127.0.0.1:5432/campusfix`.

### Every command

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API against `DATABASE_URL`, reloading on change |
| `npm run dev:memory` | Start the API against an in-process Postgres, seeded, no configuration |
| `npm run migrate` | Apply pending migrations from `supabase/migrations` |
| `npm run seed` | Load `supabase/seed.sql` (safe to run twice) |
| `npm run token -- --role admin` | Mint a development access token |
| `npm run openapi` | Write the OpenAPI document to `docs/openapi.json` |
| `npm test` | Run the test suite |
| `npm run typecheck` | Type-check without emitting |
| `npm run build` / `npm start` | Compile to `dist/`, then run it |

---

## Authenticating

Every endpoint except `/api/health` requires a bearer token:

```
Authorization: Bearer <supabase access token>
```

Tokens are issued by Supabase Auth. The API verifies the HS256 signature against the
project's JWT secret **locally** — no network call to Supabase on the request path, and
the service-role key is never used by this application. It then loads the caller's row
from the `profiles` table.

**The role that decides what you may do comes from that row, never from a claim in the
token.** A token asserting `"role": "admin"` buys nothing; a claim is only as trustworthy
as whoever minted it, and roles change without the user signing in again.

### Tokens for local development

```bash
npm run token -- --role admin          # first profile with that role
npm run token -- --email a.rivera@campus.edu
npm run token -- --sub <uuid> --expires 7d
```

These are signed with the same secret, so the API cannot tell them from real ones. That is
the point: the whole API and its test suite run with no Supabase project in existence. The
script refuses to run with `NODE_ENV=production`.

### Provisioning a profile

A Supabase user with no `profiles` row gets a 401 that says so, because the fix is to
create the profile rather than to sign in again. `profiles.id` must equal the Supabase
`auth.users.id`:

```sql
insert into profiles (id, email, full_name, role)
values ('<auth.users.id>', 'name@campus.edu', 'Their Name', 'staff');
```

### Note on asymmetric signing keys

`SUPABASE_JWT_SECRET` is the HS256 shared secret. If your Supabase project has been
migrated to asymmetric JWT signing keys (ES256/RS256), reveal the legacy HS256 secret on
the API settings page — verification pins HS256 and will otherwise reject every token.
Pinning the algorithm is deliberate: a verifier that honours the algorithm named *in the
token* can be handed `alg: none` and told to trust it.

---

## Conventions

**Lists** return an envelope:

```json
{
  "data": [ ... ],
  "meta": { "page": 1, "limit": 20, "total": 7, "totalPages": 1 }
}
```

`limit` defaults to 20 and is capped at 100. `totalPages` is 0 when nothing matches.

**Single resources** return the object itself, unwrapped.

**Errors** always have one shape:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "A repair cannot move from In Progress to Verified. Allowed from In Progress: Awaiting Parts, Completed.",
    "details": { "from": "In Progress", "to": "Verified", "allowed": ["Awaiting Parts", "Completed"] }
  }
}
```

| HTTP | Code | When |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Malformed request, e.g. a body that is not valid JSON |
| 401 | `UNAUTHENTICATED` | Missing, expired, or wrongly signed token; or no profile for that user |
| 403 | `FORBIDDEN` | Authenticated, but not permitted — by role, or by a rule about this record |
| 404 | `NOT_FOUND` | No such record, or no such route |
| 409 | `CONFLICT`, `INVALID_TRANSITION` | Conflicts with current state, or a duplicate value |
| 422 | `VALIDATION_FAILED`, `INSUFFICIENT_STOCK` | Failed validation, or would break a domain rule |
| 429 | `RATE_LIMITED` | Too many mutating requests |
| 500 | `INTERNAL_ERROR` | Unexpected. The response carries the request id it was logged against |

`VALIDATION_FAILED` carries `details.fieldErrors`. A 500 never carries a stack trace or an
internal message in production: the detail goes to the server log against the
`X-Request-Id` the response header also carries, so a report is traceable without leaking
internals.

**Timestamps** are ISO 8601 UTC. Plain dates — purchase, warranty, last serviced — are
`YYYY-MM-DD` with no timezone attached, because a purchase date has no time of day.

**Derived fields.** `location` (`"{building} · {room}"`), `isLowStock`, `openRepairCount`
and technicians' job counts are computed on read, never stored. A stored copy of a derived
value is a copy that can disagree with its source.

---

## The repair workflow

```
Submitted ──▶ Assigned ──▶ In Progress ──▶ Completed ──▶ Verified
                               ▲   │
                               │   ▼
                        Awaiting Parts
```

| From | May move to |
| --- | --- |
| `Submitted` | `Assigned` |
| `Assigned` | `In Progress` |
| `In Progress` | `Awaiting Parts`, `Completed` |
| `Awaiting Parts` | `In Progress` |
| `Completed` | `Verified` |
| `Verified` | — final |

Anything else is `409 INVALID_TRANSITION`, and the response lists what *is* allowed from
the current status, so a client does not need its own copy of the workflow to show a
useful message.

### Who may do what

| Action | admin | technician | staff |
| --- | --- | --- | --- |
| Report a fault | yes | yes | yes |
| Read the board | all | all | all |
| Edit a repair's details | yes | no | own, while `Submitted` |
| Move it through the workflow | yes | only repairs assigned to them | no |
| Mark `Verified` | yes | no | no |
| Assign a technician | yes | no | no |
| Delete a repair | yes | no | no |
| Create or edit assets and stock | yes | no | no |
| Change asset condition, adjust stock | yes | yes | no |
| Record parts and notes on a repair | yes | on their own jobs | no |

Two of these are worth their reasoning. A technician cannot mark their own work
`Verified`, because a check you perform on yourself is not a check. And a reporter may
correct their own ticket only until it is assigned, because after that the details are
what somebody has been dispatched against.

### What a change sets off

Each of these happens in the same transaction as the change itself, so the history can
never disagree with the record:

- Reporting a fault against an asset flags that asset `Needs Repair` — unless it is
  `Decommissioned`, which is left alone rather than quietly revived.
- Assigning a `Submitted` repair also moves it to `Assigned`, so the board never shows a
  repair that has a technician but still reads as unassigned.
- Closing a repair returns its asset to `Operational` and stamps `lastServiced` — but only
  when nothing else is still outstanding against that asset. One of two faults being fixed
  does not make the equipment operational.
- Recording a part consumes stock; removing the record returns it.
- **Every** mutation appends an entry to the repair's activity trail. The trail is
  append-only: there is no endpoint that edits or deletes an entry.

### Stock

Adjustments are signed deltas, never absolute values:

```http
POST /api/inventory/{id}/adjust
{ "delta": -2, "reason": "Used on REP-000142" }
```

The arithmetic happens in the database against a locked row, so two movements at the same
moment add up instead of one overwriting the other. An adjustment that would take the
balance below zero is refused with `422 INSUFFICIENT_STOCK` and the figure actually
available. `PATCH /api/inventory/{id}` deliberately does not accept `quantity` at all.

---

## Endpoints

Full detail, with schemas and examples, is at `/api/docs`.

```
GET    /api/health                       no auth; liveness + database reachability
GET    /api/me                           the caller's profile
PATCH  /api/me                           update your own display details

GET    /api/dashboard/stats              every dashboard figure, in one request

GET    /api/repairs                      filter, search, sort, paginate
POST   /api/repairs                      report a fault
GET    /api/repairs/{id}                 with activity trail and parts
PATCH  /api/repairs/{id}
DELETE /api/repairs/{id}                 admin
POST   /api/repairs/{id}/status          run the status machine
POST   /api/repairs/{id}/assign          admin
DELETE /api/repairs/{id}/assign          admin; back to the unassigned queue
GET    /api/repairs/{id}/activities
POST   /api/repairs/{id}/activities      add a note
POST   /api/repairs/{id}/parts           consume stock
DELETE /api/repairs/{id}/parts/{itemId}  return stock

GET    /api/assets
POST   /api/assets                       admin; tag generated if omitted
GET    /api/assets/{id}
PATCH  /api/assets/{id}                  admin
DELETE /api/assets/{id}                  admin
POST   /api/assets/{id}/status           admin or technician

GET    /api/inventory                    lowStock=true for the reorder list
POST   /api/inventory                    admin; SKU generated if omitted
GET    /api/inventory/{id}
PATCH  /api/inventory/{id}               admin
DELETE /api/inventory/{id}               admin
POST   /api/inventory/{id}/adjust        admin or technician

GET    /api/technicians                  with computed workload
GET    /api/technicians/{id}
PATCH  /api/technicians/{id}             own record, or admin

GET    /api/docs                         Swagger UI
GET    /api/docs/openapi.json            the raw OpenAPI 3.1 document
```

### Repair list filters

`status`, `priority`, `category`, `assignedTo` (a technician id or the literal
`unassigned`), `reportedBy`, `assetId`, `building`, `open` (`true`/`false`), `q`
(free text over title, description, ticket number and location), plus `sort`
(`createdAt`, `updatedAt`, `priority`, `status`, `ticketNumber`), `direction`, `page`
and `limit`.

Sorting by `priority` or `status` follows severity and workflow order rather than the
alphabet, so `?sort=priority&direction=desc` puts Urgent first.

---

## How the documentation stays true

`/api/docs` is not maintained by hand. Each route is declared once, in a typed table that
carries its path, method, role requirement, and its Zod request and response schemas
(`server/src/routes/*.routes.ts`). That one table both mounts the Express handlers and
generates the OpenAPI document.

So an endpoint cannot exist without being documented — there is no second list to forget —
and the documented request body is the object that actually validates the request. The
test suite asserts both directions: every mounted route appears in the document, and every
documented path is mounted.

`npm run openapi` writes the same document to [`openapi.json`](./openapi.json) so the
contract can be committed, diffed in review, and fed to client generators or Postman
without the server running.

---

## Architecture

```
routes/        HTTP only: validate input, call a service, shape the response
services/      domain rules: the status machine, role gates, stock limits, the audit trail
repositories/  SQL; the only layer that knows table or column names
db/            a two-method Db interface: query and transaction
```

`createApp({ db, config })` is a factory and never calls `listen` — binding a port is
`src/index.ts`'s job alone. That is what lets the test suite stand up a complete API over
its own database, with no ports and nothing shared between test files.

The `Db` interface is deliberately tiny so that production can supply node-postgres and
the tests can supply **PGlite** — real Postgres compiled to WebAssembly, running in
process. The tests therefore run the actual migration files and the actual SQL, against an
engine that enforces the real `CHECK` constraints, foreign keys, row locks and rollback
semantics. Nothing about the database is mocked.

---

## Tests

```bash
cd server
npm test
```

178 tests across 7 files: authentication (including expired, forged and `alg: none`
tokens), the status machine, the role rules, transactional side effects, stock arithmetic,
list filtering and pagination, the error contract, the migration runner, and the generated
OpenAPI document.

See [`schema.md`](./schema.md) for the database design and a note on how Row Level
Security relates to the API's own authorisation.
