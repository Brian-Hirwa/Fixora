import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runMigrations } from '../src/db/migrate.js'
import { PgliteDb } from './helpers/pglite.js'
import { ADMIN, REPAIR_PROJECTOR, createHarness, type Harness } from './helpers/harness.js'

let h: Harness

beforeAll(async () => {
  h = await createHarness()
}, 120_000)

afterAll(async () => {
  await h?.close()
})

/**
 * The services rely on `db.transaction` to make a status change, an asset
 * update and an audit entry succeed or fail together. These tests check that
 * mechanism directly, because every "all or nothing" claim elsewhere rests on
 * it being true.
 */
describe('transactions', () => {
  it('commits every write when the callback resolves', async () => {
    await h.db.transaction(async (tx) => {
      await tx.query(
        'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
        [REPAIR_PROJECTOR, ADMIN, 'First of two entries'],
      )
      await tx.query(
        'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
        [REPAIR_PROJECTOR, ADMIN, 'Second of two entries'],
      )
    })

    const { rows } = await h.db.query<{ total: number }>(
      "select count(*)::int as total from repair_activities where action like '%of two entries'",
    )
    expect(rows[0]?.total).toBe(2)
  })

  it('rolls every write back when the callback throws', async () => {
    const attempt = h.db.transaction(async (tx) => {
      await tx.query(
        'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
        [REPAIR_PROJECTOR, ADMIN, 'Entry that must not survive'],
      )
      await tx.query("update repairs set status = 'Completed' where id = $1", [REPAIR_PROJECTOR])
      throw new Error('Something went wrong after the writes.')
    })

    await expect(attempt).rejects.toThrow('Something went wrong after the writes.')

    const { rows: activities } = await h.db.query<{ total: number }>(
      "select count(*)::int as total from repair_activities where action = 'Entry that must not survive'",
    )
    expect(activities[0]?.total).toBe(0)

    const { rows: repair } = await h.db.query<{ status: string }>(
      'select status from repairs where id = $1',
      [REPAIR_PROJECTOR],
    )
    expect(repair[0]?.status).toBe('In Progress')
  })

  it('rolls back a constraint violation raised by the database itself', async () => {
    const attempt = h.db.transaction(async (tx) => {
      await tx.query(
        'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
        [REPAIR_PROJECTOR, ADMIN, 'Entry before the constraint fires'],
      )
      // quantity >= 0 is enforced by a CHECK constraint.
      await tx.query('update inventory_items set quantity = -5')
    })

    await expect(attempt).rejects.toMatchObject({ code: '23514' })

    const { rows } = await h.db.query<{ total: number }>(
      "select count(*)::int as total from repair_activities where action = 'Entry before the constraint fires'",
    )
    expect(rows[0]?.total).toBe(0)
  })

  it('maps a nested transaction to a savepoint, so the inner one can fail alone', async () => {
    await h.db.transaction(async (tx) => {
      await tx.query(
        'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
        [REPAIR_PROJECTOR, ADMIN, 'Outer entry survives'],
      )

      await expect(
        tx.transaction(async (inner) => {
          await inner.query(
            'insert into repair_activities (repair_id, actor_id, action) values ($1, $2, $3)',
            [REPAIR_PROJECTOR, ADMIN, 'Inner entry is discarded'],
          )
          throw new Error('inner failure')
        }),
      ).rejects.toThrow('inner failure')
    })

    const { rows } = await h.db.query<{ action: string }>(
      "select action from repair_activities where action like '%entry%' order by action",
    )
    expect(rows.map((r) => r.action)).toEqual(['Outer entry survives'])
  })
})

describe('the migration runner', () => {
  async function tempMigrations(files: Record<string, string>): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'campusfix-migrations-'))
    for (const [name, contents] of Object.entries(files)) {
      await writeFile(join(dir, name), contents, 'utf8')
    }
    return dir
  }

  it('applies files in filename order and records them', async () => {
    const db = await PgliteDb.create()
    try {
      const dir = await tempMigrations({
        '0001_first.sql': 'create table alpha (id int primary key);',
        '0002_second.sql': 'create table beta (alpha_id int references alpha (id));',
      })

      const result = await runMigrations(db, dir)

      expect(result.applied).toEqual(['0001_first.sql', '0002_second.sql'])
      expect(result.skipped).toEqual([])

      const { rows } = await db.query<{ filename: string }>(
        'select filename from schema_migrations order by filename',
      )
      expect(rows.map((r) => r.filename)).toEqual(['0001_first.sql', '0002_second.sql'])
    } finally {
      await db.close()
    }
  })

  it('is safe to run twice', async () => {
    const db = await PgliteDb.create()
    try {
      const dir = await tempMigrations({ '0001_first.sql': 'create table alpha (id int);' })

      await runMigrations(db, dir)
      const second = await runMigrations(db, dir)

      expect(second.applied).toEqual([])
      expect(second.skipped).toEqual(['0001_first.sql'])
    } finally {
      await db.close()
    }
  })

  it('refuses to continue when an applied migration has been edited', async () => {
    const db = await PgliteDb.create()
    try {
      const dir = await tempMigrations({ '0001_first.sql': 'create table alpha (id int);' })
      await runMigrations(db, dir)

      // Editing a migration that has already run leaves the database and the
      // file disagreeing, and the next deployment would build a different
      // schema. It has to fail loudly.
      await writeFile(join(dir, '0001_first.sql'), 'create table alpha (id int, extra text);', 'utf8')

      await expect(runMigrations(db, dir)).rejects.toThrow(/has changed since it was applied/)
    } finally {
      await db.close()
    }
  })

  it('rolls a failing migration back rather than leaving it half applied', async () => {
    const db = await PgliteDb.create()
    try {
      const dir = await tempMigrations({
        '0001_broken.sql': `
          create table good_table (id int);
          create table bad_table (id int references table_that_does_not_exist (id));
        `,
      })

      await expect(runMigrations(db, dir)).rejects.toThrow()

      const { rows } = await db.query<{ exists: boolean }>(
        "select exists (select 1 from information_schema.tables where table_name = 'good_table') as exists",
      )
      expect(rows[0]?.exists).toBe(false)
    } finally {
      await db.close()
    }
  })

  it('applies the real CampusFix migrations, constraints included', async () => {
    // The harness already ran them; this asserts the schema they produce.
    const { rows: tables } = await h.db.query<{ table_name: string }>(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'
        order by table_name`,
    )
    const names = tables.map((t) => t.table_name)

    expect(names).toContain('profiles')
    expect(names).toContain('technicians')
    expect(names).toContain('assets')
    expect(names).toContain('inventory_items')
    expect(names).toContain('repairs')
    expect(names).toContain('repair_activities')
    expect(names).toContain('repair_parts')
  })

  it('enables row level security on every application table', async () => {
    const { rows } = await h.db.query<{ tablename: string; rowsecurity: boolean }>(
      `select tablename, rowsecurity from pg_tables
        where schemaname = 'public' and tablename <> 'schema_migrations'`,
    )

    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.rowsecurity, `${row.tablename} should have RLS enabled`).toBe(true)
    }
  })

  it('refuses a repair status the workflow does not define', async () => {
    // The CHECK constraint is the backstop behind the Zod enum.
    await expect(
      h.db.query("update repairs set status = 'Nearly Done' where id = $1", [REPAIR_PROJECTOR]),
    ).rejects.toMatchObject({ code: '23514' })
  })

  it('keeps the updated_at trigger current', async () => {
    const { rows: before } = await h.db.query<{ updated_at: Date }>(
      'select updated_at from repairs where id = $1',
      [REPAIR_PROJECTOR],
    )

    await h.db.query("update repairs set title = 'A new title for this repair' where id = $1", [
      REPAIR_PROJECTOR,
    ])

    const { rows: after } = await h.db.query<{ updated_at: Date }>(
      'select updated_at from repairs where id = $1',
      [REPAIR_PROJECTOR],
    )

    expect(new Date(after[0]!.updated_at).getTime()).toBeGreaterThan(
      new Date(before[0]!.updated_at).getTime(),
    )
  })
})
