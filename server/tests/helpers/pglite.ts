import { PGlite } from '@electric-sql/pglite'
import type { Db, QueryResult } from '../../src/db/types.js'

/**
 * A Db backed by PGlite: real Postgres, compiled to WebAssembly, running in
 * this process.
 *
 * This is the whole reason the application depends on a two-method `Db`
 * interface rather than on node-postgres directly. The tests run the actual
 * migration files and the actual SQL the repositories issue, against an engine
 * that enforces the real CHECK constraints, foreign keys, row locks and
 * transaction semantics - with no Postgres installed and no Docker.
 *
 * A mock would have let every one of those go unverified.
 */
export class PgliteDb implements Db {
  constructor(
    private readonly pg: PGlite,
    private readonly depth = 0,
  ) {}

  static async create(): Promise<PgliteDb> {
    return new PgliteDb(await PGlite.create())
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    // PGlite's `query` takes one parameterised statement; `exec` takes a whole
    // script. Migration files and the seed file arrive here as scripts with no
    // parameters, so the absence of parameters selects the right call.
    if (params === undefined || params.length === 0) {
      const results = await this.pg.exec(sql)
      const last = results.at(-1)
      return {
        rows: (last?.rows ?? []) as T[],
        rowCount: last?.affectedRows ?? last?.rows?.length ?? 0,
      }
    }

    const result = await this.pg.query<T>(sql, params as unknown[])
    return {
      rows: result.rows,
      rowCount: result.affectedRows ?? result.rows.length,
    }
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
