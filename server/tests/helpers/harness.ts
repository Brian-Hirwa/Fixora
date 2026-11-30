import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Express } from 'express'
import jwt from 'jsonwebtoken'
import supertest from 'supertest'
import { createApp } from '../../src/app.js'
import type { AppConfig } from '../../src/config/env.js'
import { runMigrations } from '../../src/db/migrate.js'
import type { Db } from '../../src/db/types.js'
import { PgliteDb } from './pglite.js'

const here = dirname(fileURLToPath(import.meta.url))
const supabaseDir = resolve(here, '..', '..', '..', 'supabase')
const migrationsDir = resolve(supabaseDir, 'migrations')
const seedPath = resolve(supabaseDir, 'seed.sql')

/** Any value will do, as long as signing and verifying use the same one. */
export const TEST_JWT_SECRET = 'test-secret-which-is-long-enough-to-pass-validation'

export const testConfig: AppConfig = {
  nodeEnv: 'test',
  corsOrigins: ['http://127.0.0.1:5180'],
  jwtSecret: TEST_JWT_SECRET,
  jwtAudience: 'authenticated',
  rateLimit: { windowMs: 60_000, max: 1000 },
}

export interface Harness {
  db: Db
  app: Express
  request: supertest.Agent
  /** Restores the seeded dataset. Call between tests that mutate it. */
  reset: () => Promise<void>
  close: () => Promise<void>
}

const TABLES = [
  'repair_parts',
  'repair_activities',
  'repairs',
  'inventory_items',
  'assets',
  'technicians',
  'profiles',
] as const

/**
 * Stands up an API over its own in-process Postgres, with the real migrations
 * applied and the demonstration dataset loaded.
 *
 * Rate limiting is off: a limiter shared across a test file would make results
 * depend on how many tests ran before, which is the opposite of what a test
 * should do.
 */
export async function createHarness(): Promise<Harness> {
  const db = await PgliteDb.create()
  await runMigrations(db, migrationsDir)

  const seedSql = await readFile(seedPath, 'utf8')
  const seed = async () => {
    await db.query(seedSql)
  }
  await seed()

  const app = createApp({ db, config: testConfig, enableRateLimit: false })

  return {
    db,
    app,
    request: supertest.agent(app),
    reset: async () => {
      // TRUNCATE rather than DELETE: it also lets the ticket-number sequence be
      // restarted, so repair ticket numbers are predictable in every test.
      await db.query(`truncate ${TABLES.join(', ')} cascade`)
      await db.query('alter sequence repair_ticket_seq restart with 143')
      await seed()
    },
    close: () => db.close(),
  }
}

/** Mints a token the API will accept, exactly as Supabase Auth would issue one. */
export function tokenFor(profileId: string, options: { expiresIn?: string } = {}): string {
  return jwt.sign(
    {
      sub: profileId,
      email: 'token@campus.edu',
      role: 'authenticated',
      aud: 'authenticated',
    },
    TEST_JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: (options.expiresIn ?? '1h') as jwt.SignOptions['expiresIn'],
    },
  )
}

export function authHeader(profileId: string): [string, string] {
  return ['Authorization', `Bearer ${tokenFor(profileId)}`]
}

// ---------------------------------------------------------------------------
// Ids from supabase/seed.sql, named so the tests read as sentences.
// ---------------------------------------------------------------------------

export const ADMIN = 'a0000000-0000-4000-8000-000000000001' // Dr. Marcus Vance
export const TECH_ALEX = 'b0000000-0000-4000-8000-000000000001' // Electrical & AV
export const TECH_OSEI = 'b0000000-0000-4000-8000-000000000002' // Plumbing
export const TECH_KIM = 'b0000000-0000-4000-8000-000000000003' // HVAC
export const TECH_SANTOS = 'b0000000-0000-4000-8000-000000000004' // Carpentry
export const STAFF_SARAH = 'c0000000-0000-4000-8000-000000000001'
export const STAFF_MARK = 'c0000000-0000-4000-8000-000000000002'

export const ASSET_PROJECTOR = 'd0000000-0000-4000-8000-000000000001' // Needs Repair
export const ASSET_LIGHTS = 'd0000000-0000-4000-8000-000000000002' // In Maintenance
export const ASSET_DESKS = 'd0000000-0000-4000-8000-000000000003' // Needs Repair
export const ASSET_FUME_HOOD = 'd0000000-0000-4000-8000-000000000004' // Needs Repair
export const ASSET_FAN = 'd0000000-0000-4000-8000-000000000005' // Operational
export const ASSET_CHILLER = 'd0000000-0000-4000-8000-000000000007' // Operational
export const ASSET_GENERATOR = 'd0000000-0000-4000-8000-000000000008' // Operational

export const ITEM_LED_TUBES = 'e0000000-0000-4000-8000-000000000001' // 14 in stock, threshold 20
export const ITEM_HDMI = 'e0000000-0000-4000-8000-000000000002' // 3 in stock, used by a repair
export const ITEM_BALL_VALVE = 'e0000000-0000-4000-8000-000000000003' // 2 in stock
export const ITEM_BREAKERS = 'e0000000-0000-4000-8000-000000000005' // 16 in stock, unused
export const ITEM_BRACKETS = 'e0000000-0000-4000-8000-000000000006' // 45 in stock, unused

export const REPAIR_PROJECTOR = 'f0000000-0000-4000-8000-000000000001' // In Progress, Alex
export const REPAIR_LIGHTING = 'f0000000-0000-4000-8000-000000000002' // Assigned, Alex
export const REPAIR_FUME_HOOD = 'f0000000-0000-4000-8000-000000000003' // In Progress, Kim
export const REPAIR_DESKS = 'f0000000-0000-4000-8000-000000000004' // Awaiting Parts, Santos
export const REPAIR_SINK = 'f0000000-0000-4000-8000-000000000005' // In Progress, Osei
export const REPAIR_FAN = 'f0000000-0000-4000-8000-000000000006' // Completed, Alex
export const REPAIR_GATE = 'f0000000-0000-4000-8000-000000000007' // Verified, Santos

/** A syntactically valid uuid that is not in the database. */
export const MISSING_ID = '00000000-0000-4000-8000-00000000dead'
