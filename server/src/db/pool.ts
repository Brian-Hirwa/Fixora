import pg from 'pg'
import type { Db, QueryResult } from './types.js'

const { Pool, types } = pg

/**
 * node-postgres returns NUMERIC as a string, because an arbitrary-precision
 * decimal does not always fit a JavaScript number. CampusFix only stores small
 * decimals (unit costs, estimated hours), and the API contract says they are
 * numbers, so parse them here rather than in every mapper.
 *
 * 1700 is NUMERIC's type oid. int8/bigint is deliberately left alone - counts
 * are cast with ::int in SQL instead, which is both explicit and exact.
 */
const NUMERIC_OID = 1700
types.setTypeParser(NUMERIC_OID, (value) => (value === null ? null : Number(value)))

/** DATE columns should stay calendar dates, not become timezone-shifted Dates. */
const DATE_OID = 1082
types.setTypeParser(DATE_OID, (value) => value)

export interface PoolDbOptions {
  connectionString: string
  /** Supabase requires TLS; a local Postgres generally has none. */
  ssl?: boolean
  max?: number
}

/**
 * Wraps a single pg client (inside a transaction) as a Db. Nested transactions
 * become savepoints so a service can call another service that also wants one.
 */
class ClientDb implements Db {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly depth = 0,
  ) {}

  async query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    const result = await this.client.query(sql, params as unknown[] | undefined)
    return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
  }

  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    const name = `sp_${this.depth + 1}`
    await this.client.query(`savepoint ${name}`)
    try {
      const value = await fn(new ClientDb(this.client, this.depth + 1))
      await this.client.query(`release savepoint ${name}`)
      return value
    } catch (error) {
      await this.client.query(`rollback to savepoint ${name}`)
      throw error
    }
  }

  async close(): Promise<void> {
    // The pool owns this client's lifetime; the transaction releases it.
  }
}

export class PoolDb implements Db {
  private readonly pool: pg.Pool

  constructor(options: PoolDbOptions) {
    this.pool = new Pool({
      connectionString: options.connectionString,
      max: options.max ?? 10,
      // `rejectUnauthorized: false` is what Supabase's own connection snippets
      // use: the certificate chain is not pinned, the connection is still
      // encrypted. Set DATABASE_SSL=false for a local database.
      ...(options.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
    })
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    const result = await this.pool.query(sql, params as unknown[] | undefined)
    return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
  }

  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('begin')
      const value = await fn(new ClientDb(client))
      await client.query('commit')
      return value
    } catch (error) {
      try {
        await client.query('rollback')
      } catch {
        // A rollback failure means the connection is already unusable. The
        // original error is the one worth reporting.
      }
      throw error
    } finally {
      client.release()
    }
  }

  async close(): Promise<void> {
    await this.pool.end()
  }
}
