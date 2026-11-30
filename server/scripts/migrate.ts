import { loadDotEnv, parseEnv, shouldUseSsl } from '../src/config/env.js'
import { runMigrations, migrationsDir } from '../src/db/migrate.js'
import { PoolDb } from '../src/db/pool.js'

/**
 * Applies pending migrations.  `npm run migrate`
 *
 * Safe to run repeatedly: files already applied are verified against their
 * recorded checksum and skipped.
 */
loadDotEnv()

const env = parseEnv()
const db = new PoolDb({ connectionString: env.DATABASE_URL, ssl: shouldUseSsl(env) })

try {
  console.log(`Applying migrations from ${migrationsDir}`)
  const { applied, skipped } = await runMigrations(db)

  if (skipped.length > 0) {
    console.log(`Already applied: ${skipped.join(', ')}`)
  }
  if (applied.length === 0) {
    console.log('Nothing to do - the database is up to date.')
  } else {
    for (const filename of applied) console.log(`  applied ${filename}`)
    console.log(`Applied ${applied.length} migration${applied.length === 1 ? '' : 's'}.`)
  }
} catch (error) {
  console.error('\nMigration failed:')
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await db.close()
}
