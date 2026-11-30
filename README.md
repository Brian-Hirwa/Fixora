# CampusFix — School Maintenance & Repair Management System

A web application that lets a school report maintenance problems, keep a register of its
assets and spare-part stock, assign technicians, and track every repair from the first
report through to verified completion.

**Architecture:** React (Vite + TypeScript) → Express API (TypeScript) → Supabase PostgreSQL.

---

## Current status

| Phase | Scope | State |
| ----- | ----- | ----- |
| 1 | Project inspection, repo structure, tooling | ✅ Done |
| 2 | Landing page, routing, sign-in entry point | ✅ Done |
| 3 | Database schema, SQL migrations, RLS, Express API, API docs | ✅ Done |
| 4 | Connect frontend to API, auth, app pages | ⏳ Not started |
| 5 | Testing and polish | ⏳ Not started |

**Honest note on what works today.** Two halves that do not yet talk to each other:

- **The API is complete and tested.** Every endpoint the frontend needs exists, enforces
  the repair workflow and the role rules, and is covered by 178 passing tests that run
  against a real Postgres. Browsable documentation is at `/api/docs`.
- **The frontend is still Phase 2.** The landing page and sign-in page are real, working
  React pages, but sign-in is not connected — submitting the form shows a notice saying so
  rather than pretending to sign you in. The app pages still read from `localStorage`, and
  every number in the landing page's dashboard preview is labelled demonstration data.

Phase 4 is the work of replacing that `localStorage` with calls to the API.

---

## Requirements

- Node.js 20 or newer (developed on v24.12.0)
- npm 10 or newer (developed on 11.6.2)
- A Supabase project — or any Postgres — for the API. Not needed for the landing page,
  and not needed at all if you run the API with `npm run dev:memory`.

---

## Running it locally

### The API

```bash
cd server
npm install
npm run dev:memory
```

Open **http://127.0.0.1:4000/api/docs**. That starts the API against an in-process
Postgres with the demonstration data loaded, and prints an admin token to paste into
**Authorize** — no database to install and no Supabase project required.

To run it against a real database instead, copy `server/.env.example` to `server/.env`,
fill in `DATABASE_URL` and `SUPABASE_JWT_SECRET`, then:

```bash
npm run migrate   # create the schema
npm run seed      # optional: load the demonstration data
npm run dev
```

Full detail in **[docs/api.md](docs/api.md)**; the database design is in
**[docs/schema.md](docs/schema.md)**.

### The frontend

```bash
cd client
npm install
npm run dev
```

Then open **http://127.0.0.1:5180/**

The dev server uses port **5180** rather than Vite's default 5173, so this project can run
alongside your other local projects without a port clash. It binds to `127.0.0.1`
explicitly, because on Windows Vite's default binds to IPv6 only and some browsers then
fail to reach `localhost`.

### Other useful commands

```bash
cd client
npm run build     # type-check with tsc, then build for production into client/dist
npm run preview   # serve the production build locally
npm run lint      # run oxlint
```

---

## Project structure

```
.
├── client/                  React + Vite + TypeScript frontend
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── landing/     One file per landing-page section
│   │   │   │   ├── Navbar.tsx
│   │   │   │   ├── Hero.tsx
│   │   │   │   ├── AppPreview.tsx      Designed dashboard preview (real components)
│   │   │   │   ├── Features.tsx
│   │   │   │   ├── HowItWorks.tsx
│   │   │   │   ├── WhyItMatters.tsx
│   │   │   │   ├── CallToAction.tsx
│   │   │   │   ├── Footer.tsx
│   │   │   │   └── navLinks.ts         Shared nav anchors
│   │   │   └── ui/          Small reusable building blocks
│   │   │       ├── Badge.tsx           Status / priority pills
│   │   │       ├── Button.tsx          Button, LinkButton, AnchorButton
│   │   │       ├── buttonStyles.ts     Button appearance in one place
│   │   │       ├── Card.tsx
│   │   │       ├── Container.tsx       Shared page width + padding
│   │   │       ├── Logo.tsx
│   │   │       └── SectionHeading.tsx
│   │   ├── pages/
│   │   │   ├── LandingPage.tsx
│   │   │   ├── SignInPage.tsx
│   │   │   └── NotFoundPage.tsx
│   │   ├── lib/             API client and helpers (filled in from Phase 4)
│   │   ├── App.tsx          Route definitions
│   │   ├── main.tsx         Entry point
│   │   └── index.css        Design tokens + global styles
│   ├── .env.example
│   └── vite.config.ts
├── server/                  Express API (TypeScript)
│   ├── src/
│   │   ├── routes/          One typed table per resource: mounts handlers AND
│   │   │                      generates the OpenAPI document
│   │   ├── services/        Domain rules: status machine, role gates, stock
│   │   ├── repositories/    SQL; the only layer that names tables or columns
│   │   ├── schemas/         Zod; validation, TypeScript types and docs in one
│   │   ├── middleware/      Auth, role gates, request id, error handling
│   │   ├── db/              The Db interface, pg pool, migration runner
│   │   ├── docs/            OpenAPI builder and Swagger UI
│   │   ├── app.ts           createApp({ db, config })
│   │   └── index.ts         The only file that reads env and binds a port
│   ├── scripts/             migrate, seed, token, openapi, dev:memory
│   ├── tests/               178 tests over a real in-process Postgres
│   └── .env.example
├── supabase/
│   ├── migrations/          0001_schema.sql, 0002_rls.sql
│   └── seed.sql             Demonstration data (never applied by `migrate`)
└── docs/
    ├── api.md               Running it, authenticating, conventions, workflow
    ├── schema.md            Table-by-table design notes, and RLS honestly
    └── openapi.json         The generated contract, committed for review
```

### Why the landing page is split into many small files

Each section (hero, features, workflow, …) lives in its own file. That keeps every file
short enough to read in one sitting, and means changing the features list never risks
breaking the navigation bar.

---

## Design system

Instead of a `tailwind.config.js`, Tailwind CSS v4 keeps the design system in CSS. All of
the project's colours, fonts and shadows are declared once in the `@theme` block at the top
of `client/src/index.css`, and each one automatically becomes a utility class:

| Token | Utility classes | Used for |
| ----- | --------------- | -------- |
| `--color-ink-900` | `bg-ink-900`, `text-ink-900` | Dark panels, footer, headings |
| `--color-porcelain` | `bg-porcelain` | Warm off-white page background |
| `--color-teal-500` | `bg-teal-500`, `text-teal-500` | The single primary action colour |
| `--color-line` | `border-line` | Subtle neutral borders |
| `--color-muted` | `text-muted` | Secondary body text |
| `--color-status-*` | `bg-status-urgent-bg`, … | Repair status and priority badges |

The status tokens are deliberately named after the workflow rather than after colours, so
the same `Badge` component can be reused inside the real application later.

Accessibility and motion are handled globally in the same file: one consistent
`:focus-visible` ring for every interactive element, and a `prefers-reduced-motion` block
that disables animation and smooth scrolling for users who ask for that.

---

## Configuration you need to supply

Secrets are never committed. `.gitignore` excludes every `.env` file.

Copy `client/.env.example` to `client/.env.local` and fill in your own values:

| Variable | Where it comes from | Notes |
| -------- | ------------------- | ----- |
| `VITE_SUPABASE_URL` | Supabase dashboard → Project Settings → API | Public, safe in the browser |
| `VITE_SUPABASE_ANON_KEY` | Same page, the "anon"/publishable key | Public; only safe because Row Level Security is enabled |
| `VITE_API_BASE_URL` | Leave empty in development | Requests go through the Vite proxy to the Express server |

**Do not put the Supabase service-role key in `client/`.** Anything prefixed with `VITE_`
is compiled into the JavaScript bundle that the browser downloads, and the service-role key
bypasses Row Level Security entirely.

As it turns out, the server does not need that key either. Copy `server/.env.example` to
`server/.env` and fill in:

| Variable | Where it comes from | Notes |
| -------- | ------------------- | ----- |
| `DATABASE_URL` | Supabase → Project Settings → Database → Connection string (URI) | Or any Postgres connection string |
| `SUPABASE_JWT_SECRET` | Supabase → Project Settings → API → JWT Secret | Used to verify token signatures locally. Treat it like a password |
| `CORS_ORIGIN` | — | Defaults to the Vite dev server, `http://127.0.0.1:5180` |

The API verifies Supabase access tokens offline against the JWT secret, so there is no
network call to Supabase on the request path and **the service-role key is never used by
this project at all**. Fill these in directly in your local `.env` file — you will never
need to paste a secret into a chat window.

You will never need to paste a secret into a chat window — fill these in directly in your
local `.env.local` file.

---

## Verified so far

Commands actually run against this project, with their actual results.

**Server:**

- `npx tsc --noEmit` — passes with no type errors
- `npm test` — **178 tests across 7 files, all passing**, run against a real Postgres
  (PGlite) with the real migrations applied
- `npm run openapi` — generates 18 paths, 31 operations, 37 schemas
- `npm run dev:memory` then `curl` — `/api/health` returns 200; a missing token returns
  the documented 401; an illegal workflow transition returns 409 `INVALID_TRANSITION`
  listing the legal next statuses; an over-draw on stock returns 422 `INSUFFICIENT_STOCK`
  with the quantity available
- Swagger UI at `/api/docs` renders, and **Try it out** executes a live request against
  the running API

**Client** (unchanged since Phase 2):

- `npx tsc -b` — passes with no type errors
- `npm run build` — succeeds (`dist/` built; ~297 kB JS, ~94 kB gzipped)
- `npx oxlint` — no errors and no warnings
- `curl http://127.0.0.1:5180/` — returns HTTP 200 and serves the CampusFix page

### Known limitations

- **The frontend does not call the API yet.** Sign-in is not functional and the app pages
  still read from `localStorage`. That is Phase 4.
- The API has not been run against a real Supabase project — this machine has no Postgres
  installed, so it was verified against PGlite, which is the same Postgres engine but not
  the same deployment. The connection string and JWT secret paths are therefore untested
  against live Supabase credentials.
- The client has no automated tests.
- Responsive behaviour was built with mobile, tablet and desktop breakpoints, but has not
  yet been checked on physical devices.
