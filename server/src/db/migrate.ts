import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Db } from './types.js'

const here = dirname(fileURLToPath(import.meta.url))

/**
 * supabase/migrations lives three levels above this file, both from src/db and
 * from the compiled dist/db. MIGRATIONS_DIR overrides it when that is not
 * true - the test helpers use that.
 */
export const migrationsDir =
  process.env.MIGRATIONS_DIR ?? resolve(here, '..', '..', '..', 'supabase', 'migrations')

export interface MigrationResult {
  applied: string[]
  skipped: string[]
}

function checksum(contents: string): string {
  // Normalise line endings first: this repo is developed on Windows, and a
  // checkout that converts LF to CRLF must not look like a changed migration.
  return createHash('sha256').update(contents.replace(/\r\n/g, '\n')).digest('hex')
}

/**
 * Applies every .sql file in `dir` that has not been applied yet, in filename
 * order, each inside its own transaction. Already-applied files are verified
 * against their recorded checksum.
 *
 * Editing a migration that has already run is the mistake this guards against:
 * the database would silently disagree with the file, and the next deployment
 * would build a different schema. It fails loudly instead.
 */
export async function runMigrations(db: Db, dir = migrationsDir): Promise<MigrationResult> {
  await db.query(`
    create table if not exists schema_migrations (
      filename   text primary key,
      checksum   text not null,
      applied_at timestamptz not null default now()
    );
  `)

  const entries = await readdir(dir)
  const files = entries.filter((name) => name.endsWith('.sql')).sort()

  const { rows: recorded } = await db.query<{ filename: string; checksum: string }>(
    'select filename, checksum from schema_migrations',
  )
  const previous = new Map(recorded.map((row) => [row.filename, row.checksum]))

  const applied: string[] = []
  const skipped: string[] = []

  for (const filename of files) {
    const contents = await readFile(join(dir, filename), 'utf8')
    const hash = checksum(contents)
    const recordedHash = previous.get(filename)

    if (recordedHash !== undefined) {
      if (recordedHash !== hash) {
        throw new Error(
          `Migration ${filename} has changed since it was applied.\n` +
            'A migration that has already run must never be edited - the database and the ' +
            'file would disagree. Add a new migration with the change instead, or reset the ' +
            'database if this is a development one.',
        )
      }
      skipped.push(filename)
      continue
    }

    await db.transaction(async (tx) => {
      await tx.query(contents)
      await tx.query('insert into schema_migrations (filename, checksum) values ($1, $2)', [
        filename,
        hash,
      ])
    })
    applied.push(filename)
  }

  return { applied, skipped }
}
