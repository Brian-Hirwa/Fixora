import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDotEnv, parseEnv, shouldUseSsl } from '../src/config/env.js'
import { PoolDb } from '../src/db/pool.js'

/**
 * Loads the demonstration dataset.  `npm run seed`
 *
 * Deliberately a separate step from `npm run migrate`: the seed lives outside
 * supabase/migrations so that demonstration rows cannot ride into a real
 * deployment on the back of a schema change. Every statement in it is
 * ON CONFLICT DO NOTHING, so running it twice is harmless.
 */
loadDotEnv()

const here = dirname(fileURLToPath(import.meta.url))
const seedPath = process.env.SEED_FILE ?? resolve(here, '..', '..', 'supabase', 'seed.sql')

const env = parseEnv()
const db = new PoolDb({ connectionString: env.DATABASE_URL, ssl: shouldUseSsl(env) })

try {
  const sql = await readFile(seedPath, 'utf8')
  console.log(`Seeding from ${seedPath}`)

  // One transaction: a seed that fails half way through would leave a
  // confusing partial dataset behind.
  await db.transaction(async (tx) => {
    await tx.query(sql)
  })

  const { rows } = await db.query<{
    profiles: number
    technicians: number
    assets: number
    inventory: number
    repairs: number
  }>(
    `select
       (select count(*)::int from profiles)        as profiles,
       (select count(*)::int from technicians)     as technicians,
       (select count(*)::int from assets)          as assets,
       (select count(*)::int from inventory_items) as inventory,
       (select count(*)::int from repairs)         as repairs`,
  )

  const counts = rows[0]
  console.log('Done. The database now holds:')
  console.log(`  ${counts?.profiles ?? 0} profiles (${counts?.technicians ?? 0} technicians)`)
  console.log(`  ${counts?.assets ?? 0} assets`)
  console.log(`  ${counts?.inventory ?? 0} inventory items`)
  console.log(`  ${counts?.repairs ?? 0} repairs`)
  console.log('\nMint a token to call the API:  npm run token -- --role admin')
} catch (error) {
  console.error('\nSeeding failed:')
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await db.close()
}
