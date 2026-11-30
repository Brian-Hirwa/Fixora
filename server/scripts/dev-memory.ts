import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'
import type { AppConfig } from '../src/config/env.js'
import { runMigrations } from '../src/db/migrate.js'
import type { Db, QueryResult } from '../src/db/types.js'

/**
 * Runs the API against an in-process Postgres.  `npm run dev:memory`
 *
 * No database to install, no Supabase project, no configuration: this starts
 * PGlite (real Postgres compiled to WebAssembly), applies the real migrations,
 * loads the demonstration data, and prints a ready-made admin token.
 *
 * It exists so the API can be run and explored on a machine that has no
 * Postgres. It is a development tool and nothing else:
 *
 *   - the data lives in memory and is gone when the process exits;
 *   - the JWT secret below is a fixed development value;
 *   - `npm run dev` is the real entry point, and talks to DATABASE_URL.
 */
const here = dirname(fileURLToPath(import.meta.url))
const supabaseDir = resolve(here, '..', '..', 'supabase')

const PORT = Number(process.env.PORT ?? 4000)
const DEV_JWT_SECRET =
  process.env.SUPABASE_JWT_SECRET ?? 'campusfix-development-only-secret-not-for-deployment'

/** The same adapter the test suite uses; see server/tests/helpers/pglite.ts. */
class PgliteDb implements Db {
  constructor(
    private readonly pg: PGlite,
    private readonly depth = 0,
  ) {}

  async query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    if (params === undefined || params.length === 0) {
      const results = await this.pg.exec(sql)
      const last = results.at(-1)
      return {
        rows: (last?.rows ?? []) as T[],
        rowCount: last?.affectedRows ?? last?.rows?.length ?? 0,
      }
    }
    const result = await this.pg.query<T>(sql, params as unknown[])
    return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length }
  }

  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    if (this.depth === 0) {
      await this.pg.exec('begin')
      try {
        const value = await fn(new PgliteDb(this.pg, 1))
        await this.pg.exec('commit')
        return value
      } catch (error) {
        await this.pg.exec('rollback')
        throw error
      }
    }
    const name = `sp_${this.depth + 1}`
    await this.pg.exec(`savepoint ${name}`)
    try {
      const value = await fn(new PgliteDb(this.pg, this.depth + 1))
      await this.pg.exec(`release savepoint ${name}`)
      return value
    } catch (error) {
      await this.pg.exec(`rollback to savepoint ${name}`)
      throw error
    }
  }

  async close(): Promise<void> {
    await this.pg.close()
  }
}

const config: AppConfig = {
  nodeEnv: 'development',
  corsOrigins: ['http://127.0.0.1:5180', 'http://localhost:5180'],
  jwtSecret: DEV_JWT_SECRET,
  jwtAudience: 'authenticated',
  rateLimit: { windowMs: 60_000, max: 1000 },
}

console.log('Starting an in-process Postgres...')
const db = new PgliteDb(await PGlite.create())

const { applied } = await runMigrations(db, resolve(supabaseDir, 'migrations'))
console.log(`Applied ${applied.length} migrations.`)

await db.query(await readFile(resolve(supabaseDir, 'seed.sql'), 'utf8'))
console.log('Loaded the demonstration data.')

const { rows } = await db.query<{ id: string; email: string }>(
  "select id, email from profiles where role = 'admin' limit 1",
)
const admin = rows[0]

const token = admin
  ? jwt.sign(
      { sub: admin.id, email: admin.email, role: 'authenticated', aud: 'authenticated' },
      DEV_JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '12h' },
    )
  : null

const app = createApp({ db, config })

const server = app.listen(PORT, () => {
  console.log(`\n  CampusFix API (in-memory)  http://127.0.0.1:${PORT}`)
  console.log(`  Documentation              http://127.0.0.1:${PORT}/api/docs`)
  console.log(`  Health                     http://127.0.0.1:${PORT}/api/health`)

  if (token) {
    console.log(`\n  Admin token (paste into Authorize in the docs page):\n`)
    console.log(`  ${token}\n`)
    console.log(`  curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:${PORT}/api/repairs\n`)
  }
  console.log('  This data is in memory and will be discarded when you stop the server.\n')
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void db.close().then(() => process.exit(0))
    })
  })
}
