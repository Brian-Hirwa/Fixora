# Supabase

```
migrations/
  0001_schema.sql   Tables, constraints, indexes, the ticket-number sequence, triggers
  0002_rls.sql      Row Level Security: helpers, policies, guarded role grants
seed.sql            Demonstration data
```

## Migrations

Applied in filename order by `npm run migrate` from `server/`, each inside its own
transaction, recorded with a SHA-256 checksum in `schema_migrations`. Running it again is
safe. Editing a file that has already been applied is refused — the database and the file
would otherwise disagree silently.

These files run unchanged on a Supabase project, on a plain Postgres 13 or newer, and on
the in-process PGlite instance the test suite uses. Nothing in them requires an extension
or the Supabase `auth` schema, which is what makes that work.

## seed.sql

Demonstration data, mirroring the sample board the frontend already shows. It lives
**outside** `migrations/` on purpose, so that migrating a real deployment can never insert
it. Apply it deliberately with `npm run seed`. Every statement is `ON CONFLICT DO NOTHING`,
so running it twice is harmless.

`supabase db reset` also picks up this path by convention.

See [../docs/schema.md](../docs/schema.md) for the design and the reasoning behind it.
